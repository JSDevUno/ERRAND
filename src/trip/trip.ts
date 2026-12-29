import {
  addDays,
  dropWithDependents,
  type IsoDate,
  type LegLookup,
  type Minute,
  type Plan,
  type PlanResult,
  planTrip,
  type Problem,
  type Recovery,
  remaining,
  type Ride,
  weekday,
} from '@/engine';
import { addPrerequisites, type CompleteErrand, type Errands } from '@/language/errands';
import { type KindId, KINDS } from '@/language/kinds';
import type { Place, Trip, TripStop } from './model';
import { branchesNear } from './places';

export type Language = 'fil' | 'en';

export interface Defaults {
  language: Language;
  today: IsoDate;
  now: Minute;
  start: Place | null;
  ride: Ride;
  held: readonly string[];
  /** Usual minutes per kind, learned from finished trips. */
  learned: Readonly<Record<string, number>>;
  newId: () => string;
}

const QUARTER = 15;
const DEFAULT_CC = 155;
const roundUp = (minute: Minute, step: number): Minute => Math.ceil(minute / step) * step;

export function createStop(
  kindId: KindId,
  defaults: Pick<Defaults, 'language' | 'start' | 'learned' | 'newId'>,
  change: Partial<TripStop> = {},
): TripStop {
  const kind = KINDS[kindId];
  const nearest = defaults.start ? branchesNear(kindId, defaults.start.at)[0] : undefined;
  return {
    id: defaults.newId(),
    kind: kindId,
    name: kind.name[defaults.language],
    place: nearest ? { name: nearest.name, at: nearest.at } : null,
    isNearby: kind.isNearby,
    hours: kind.hours.map((day) => day && { ...day }),
    hoursFrom: 'usual',
    phone: null,
    closedOnHolidays: kind.isOffice,
    duration: defaults.learned[kindId] ?? kind.duration,
    cost: 0,
    must: true,
    appointment: null,
    notBefore: null,
    needs: [...kind.needs],
    gives: [...kind.gives],
    checkedOn: null,
    isAdded: false,
    ...change,
  };
}

/** Mealtimes, so A* does not put lunch at eight in the morning. */
const MEALTIMES: Readonly<Record<string, readonly [Minute, Minute]>> = {
  Almusal: [5 * 60, 10 * 60 + 30],
  Tanghalian: [10 * 60 + 30, 14 * 60 + 30],
  Hapunan: [17 * 60, 22 * 60],
};

function mealHours(
  title: string | null,
  departAt: Minute,
  returnBy: Minute,
): TripStop['hours'] | null {
  const [lunchFrom, lunchUntil] = MEALTIMES.Tanghalian as readonly [Minute, Minute];
  const spansLunch = departAt < lunchFrom && returnBy > lunchUntil;
  const window = title ? MEALTIMES[title] : spansLunch ? MEALTIMES.Tanghalian : undefined;
  return window ? Array.from({ length: 7 }, () => ({ open: window[0], close: window[1] })) : null;
}

function toStop(
  errand: CompleteErrand,
  defaults: Defaults,
  departAt: Minute,
  returnBy: Minute,
): TripStop {
  const hours =
    errand.kind === 'meal' && errand.at === null
      ? mealHours(errand.title, departAt, returnBy)
      : null;
  return createStop(errand.kind, defaults, {
    must: errand.must,
    appointment: errand.at,
    isAdded: errand.neededBy !== null,
    ...(errand.title ? { name: errand.title } : {}),
    ...(hours ? { hours } : {}),
  });
}

/** Turns what the user said into a trip they can check and edit. */
export function createTrip(errands: Errands, defaults: Defaults): Trip {
  const held = [...new Set([...defaults.held, ...errands.has])];
  const wanted = addPrerequisites(errands.errands, held);

  let date = defaults.today;
  if (errands.dayOffset !== null) date = addDays(date, errands.dayOffset);
  else if (errands.weekday !== null) {
    date = addDays(date, (errands.weekday - weekday(date) + 7) % 7 || 7);
  }

  const isToday = date === defaults.today;
  const departAt =
    errands.departAt ?? (isToday ? Math.max(8 * 60, roundUp(defaults.now, QUARTER)) : 8 * 60);
  const latestVisit = Math.max(0, ...wanted.map((e) => (e.at ?? 0) + KINDS[e.kind].duration));
  const returnBy =
    errands.returnBy ??
    Math.min(23 * 60 + 30, Math.max(18 * 60, departAt + 6 * 60, latestVisit + 2 * 60));

  const stops = wanted.map((errand) => toStop(errand, defaults, departAt, returnBy));

  const ride: Ride =
    errands.ride === null || errands.ride === defaults.ride.type
      ? defaults.ride
      : errands.ride === 'motor'
        ? { type: 'motor', cc: DEFAULT_CC }
        : errands.ride === 'car'
          ? { type: 'car', plateEnd: null }
          : { type: 'commute' };

  return {
    id: defaults.newId(),
    name: stops[0]?.name ?? (defaults.language === 'fil' ? 'Bagong lakad' : 'New trip'),
    date,
    status: 'planned',
    start: defaults.start,
    departAt: Math.min(departAt, 23 * 60 + 45),
    returnBy,
    budget: errands.budget,
    ride,
    stops,
    progress: null,
    reminderId: null,
    createdAt: new Date().toISOString(),
  };
}

/** A stop the user still has to place on the map. */
export const needsPlace = (stop: TripStop): boolean => !stop.isNearby && stop.place === null;

export interface Context {
  held: readonly string[];
  lastRideHome: Minute;
  lookup?: LegLookup;
}

/** Items in hand now: what the user owns plus what finished stops gave. */
export function heldItems(trip: Trip, held: readonly string[]): string[] {
  const doneIds = trip.progress?.done.map((item) => item.stopId) ?? [];
  const gained = trip.stops.filter((stop) => doneIds.includes(stop.id)).flatMap((s) => s.gives);
  return [...new Set([...held, ...gained])];
}

/** Stops added only to get an item are left out once the user has that item. */
const isPointless = (stop: TripStop, held: readonly string[]): boolean =>
  stop.isAdded && stop.gives.length > 0 && stop.gives.every((item) => held.includes(item));

export function toProblem(trip: Trip, context: Context): Problem {
  if (!trip.start) throw new Error('A trip needs a starting place');
  const doneIds = trip.progress?.done.map((item) => item.stopId) ?? [];
  const problem: Problem = {
    date: trip.date,
    start: trip.start.at,
    end: trip.start.at,
    departAt: trip.departAt,
    returnBy: trip.returnBy,
    lastRideHome: context.lastRideHome,
    budget: trip.budget ?? Number.MAX_SAFE_INTEGER,
    ride: trip.ride,
    held: context.held,
    stops: trip.stops
      .filter((stop) => doneIds.includes(stop.id) || !isPointless(stop, context.held))
      .map((stop) => ({ ...stop, at: stop.isNearby ? null : (stop.place?.at ?? null) })),
  };
  if (!trip.progress) return problem;
  return remaining(problem, {
    now: trip.progress.clock,
    at: trip.progress.at.at,
    doneIds,
    held: heldItems(trip, context.held),
    spent: trip.progress.spent,
  });
}

/** Plans the trip, or what is left of it when it already started. */
export function solveTrip(trip: Trip, context: Context): PlanResult | null {
  if (!trip.start || trip.stops.some(needsPlace)) return null;
  return planTrip(toProblem(trip, context), context.lookup);
}

export function startTrip(trip: Trip, now: Minute): Trip {
  if (!trip.start) throw new Error('A trip needs a starting place');
  return {
    ...trip,
    status: 'active',
    progress: { clock: now, at: trip.start, arrivedAt: null, spent: 0, done: [] },
  };
}

export function arrive(trip: Trip, now: Minute): Trip {
  if (!trip.progress) return trip;
  return { ...trip, progress: { ...trip.progress, arrivedAt: now } };
}

export function finishStop(trip: Trip, stopId: string, plan: Plan, now: Minute): Trip {
  const stop = trip.stops.find((item) => item.id === stopId);
  const visit = plan.visits.find((item) => item.stopId === stopId);
  if (!trip.progress || !stop || !visit) return trip;
  const { progress } = trip;
  const arrivedAt = Math.min(progress.arrivedAt ?? visit.arriveAt, now);
  return {
    ...trip,
    progress: {
      clock: now,
      at: stop.isNearby || !stop.place ? progress.at : stop.place,
      arrivedAt: null,
      spent: progress.spent + stop.cost + visit.travelCost,
      done: [...progress.done, { stopId, arrivedAt, doneAt: now }],
    },
  };
}

export const finishTrip = (trip: Trip): Trip => ({ ...trip, status: 'done' });

/** The same errands again on another day, with nothing done yet. */
export function repeatTrip(trip: Trip, today: IsoDate, now: Minute, newId: () => string): Trip {
  const isToday = trip.departAt > now;
  return {
    ...trip,
    id: newId(),
    date: isToday ? today : addDays(today, 1),
    status: 'planned',
    stops: trip.stops.map((stop) => ({ ...stop, notBefore: null })),
    progress: null,
    reminderId: null,
    createdAt: new Date().toISOString(),
  };
}

/** Leaves a running trip and forgets its progress. */
export const stopTrip = (trip: Trip): Trip => ({ ...trip, status: 'planned', progress: null });

/** Minutes really spent at each finished stop, by kind. */
export function measuredStops(trip: Trip): { kind: KindId; minutes: number }[] {
  return (trip.progress?.done ?? []).flatMap(({ stopId, arrivedAt, doneAt }) => {
    const stop = trip.stops.find((item) => item.id === stopId);
    const minutes = doneAt - arrivedAt;
    return stop && minutes >= 2 && minutes <= 720 ? [{ kind: stop.kind, minutes }] : [];
  });
}

export function applyRecovery(trip: Trip, stopId: string, recovery: Recovery): Trip {
  const edit = (change: Partial<TripStop>): Trip => ({
    ...trip,
    stops: trip.stops.map((stop) => (stop.id === stopId ? { ...stop, ...change } : stop)),
  });
  switch (recovery.type) {
    case 'branch':
      return edit({
        place: { name: recovery.branch.name, at: recovery.branch.at },
        isNearby: false,
        phone: null,
      });
    case 'return':
      return edit({ notBefore: recovery.notBefore });
    case 'skip': {
      const keptIds = new Set(recovery.problem.stops.map((stop) => stop.id));
      const doneIds = new Set(trip.progress?.done.map((item) => item.stopId));
      return { ...trip, stops: trip.stops.filter((s) => keptIds.has(s.id) || doneIds.has(s.id)) };
    }
  }
}

/** Takes a stop, and whatever depends on it, out of today and into a new trip. */
export function moveToNewTrip(
  trip: Trip,
  stopId: string,
  context: Context,
  newId: () => string,
): { today: Trip; later: Trip } {
  const problem = toProblem(trip, context);
  const keptIds = new Set(dropWithDependents(problem, stopId).stops.map((stop) => stop.id));
  const moved = problem.stops.filter((stop) => !keptIds.has(stop.id)).map((stop) => stop.id);
  const movedStops = trip.stops.filter((stop) => moved.includes(stop.id));
  // Something used up today, such as cash from an ATM, must be fetched again.
  for (const stop of movedStops) {
    for (const item of stop.needs) {
      const isCovered =
        context.held.includes(item) || movedStops.some((other) => other.gives.includes(item));
      const source = trip.stops.find((other) => other.gives.includes(item));
      if (!isCovered && source) movedStops.push(source);
    }
  }
  return {
    today: { ...trip, stops: trip.stops.filter((stop) => !moved.includes(stop.id)) },
    later: {
      ...trip,
      id: newId(),
      name: trip.stops.find((stop) => stop.id === stopId)?.name ?? trip.name,
      date: addDays(trip.date, 1),
      status: 'planned',
      departAt: 8 * 60,
      returnBy: Math.max(trip.returnBy, 18 * 60),
      stops: movedStops.map((stop) => ({
        ...stop,
        id: newId(),
        notBefore: null,
        appointment: null,
      })),
      progress: null,
      reminderId: null,
      createdAt: new Date().toISOString(),
    },
  };
}

/** Opening hours of a stop on a date, or null when closed. */
export const hoursToday = (stop: TripStop, date: IsoDate) => stop.hours[weekday(date)] ?? null;
