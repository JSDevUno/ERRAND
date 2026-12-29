import {
  addDays,
  createClock,
  dropWithDependents,
  type IsoDate,
  type LatLng,
  legBetween,
  type LegLookup,
  type Minute,
  nearbyLeg,
  planHome,
  type PlanResult,
  planTrip,
  type Problem,
  type Recovery,
  remaining,
  type Ride,
  type Stop,
  weekday,
} from '@/engine';
import {
  addPrerequisites,
  type CompleteErrand,
  type Errands,
  serviceGiving,
} from '@/language/errands';
import { kindOf, serviceOf, termsOf } from '@/rules/rules';
import { OTHER_SERVICE, type RideType, type Rules } from '@/rules/schema';
import type { Place, Progress, Trip, TripStop } from './model';
import { type Branch, branchesNear } from './places';

export type Language = 'fil' | 'en';

export interface Defaults {
  rules: Rules;
  language: Language;
  today: IsoDate;
  now: Minute;
  start: Place | null;
  ride: Ride;
  held: readonly string[];
  /** Places from earlier trips. */
  used: readonly Branch[];
  newId: () => string;
}

const DAY_END = 24 * 60;
const QUARTER = 15;
const HOUR = 60;
const roundUp = (minute: Minute, step: number): Minute => Math.ceil(minute / step) * step;
const clamp = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));

export function createStop(
  kindId: string,
  {
    rules,
    language,
    start,
    used,
    newId,
  }: Pick<Defaults, 'rules' | 'language' | 'start' | 'used' | 'newId'>,
  change: Partial<TripStop> = {},
): TripStop {
  const kind = kindOf(rules, kindId);
  const service = serviceOf(kind, change.service ?? null)?.id ?? null;
  const terms = termsOf(kind, service);
  const nearest = start ? branchesNear(kind.id, start.at, rules, used)[0] : undefined;
  return {
    id: newId(),
    kind: kind.id,
    name: kind.name[language],
    place: nearest ? { name: nearest.name, at: nearest.at } : null,
    isNearby: kind.isNearby,
    hours: (nearest?.hours ?? kind.hours).map((day) => day && { ...day }),
    hoursFrom: 'usual',
    phone: null,
    closedOnHolidays: kind.isOffice,
    duration: kind.minutes,
    cost: terms.cost ?? 0,
    isPriced: terms.cost !== null || kind.isFree,
    must: true,
    appointment: null,
    notBefore: null,
    isUnbooked: false,
    needs: [...terms.needs],
    gives: [...terms.gives],
    checkedOn: null,
    isAdded: false,
    ...change,
    service,
  };
}

/** Names the app gave follow the chosen language. Names the user typed stay. */
export function translateTrip(trip: Trip, rules: Rules, language: 'fil' | 'en'): Trip {
  const translate = (name: string, kindIds: readonly string[]): string => {
    const own = rules.kinds.filter((kind) => kindIds.includes(kind.id));
    const known = [...own, ...rules.meals].find((thing) =>
      Object.values(thing.name).includes(name),
    );
    return known?.name[language] ?? name;
  };
  return {
    ...trip,
    name: translate(
      trip.name,
      trip.stops.map((stop) => stop.kind),
    ),
    stops: trip.stops.map((stop) => ({ ...stop, name: translate(stop.name, [stop.kind]) })),
  };
}

/** Mealtimes, so A* does not put lunch at eight in the morning. */
function mealFor(errand: CompleteErrand, rules: Rules, departAt: Minute, returnBy: Minute) {
  if (!kindOf(rules, errand.kind).isMeal || errand.at !== null) return undefined;
  if (errand.title) return rules.meals.find((meal) => meal.name.fil === errand.title);
  return rules.meals.find((m) => m.isUsual && departAt < m.from && returnBy > m.until);
}

function toStop(
  errand: CompleteErrand,
  defaults: Defaults,
  departAt: Minute,
  returnBy: Minute,
): TripStop {
  const { rules, language } = defaults;
  const meal = mealFor(errand, rules, departAt, returnBy);
  const named = rules.meals.find((m) => m.name.fil === errand.title)?.name[language];
  const stop = createStop(errand.kind, defaults, {
    must: errand.must,
    appointment: errand.at,
    isAdded: errand.neededBy !== null,
    service: errand.service,
    ...(errand.title ? { name: named ?? errand.title } : {}),
  });
  if (meal) stop.hours = stop.hours.map(() => ({ open: meal.from, close: meal.until }));

  // A time the user gave beats a usual closing time, except for offices.
  const { appointment } = stop;
  if (appointment !== null && !stop.closedOnHolidays) {
    stop.hours = stop.hours.map((day) => ({
      open: Math.min(day?.open ?? appointment, appointment),
      close: Math.min(DAY_END, Math.max(day?.close ?? 0, appointment + stop.duration)),
    }));
  }
  return stop;
}

function pickRide(wanted: Errands['ride'], usual: Ride, rules: Rules): Ride {
  if (wanted === null || wanted === usual.type) return usual;
  if (wanted === 'motor') return { type: 'motor', cc: rules.vehicle.usualCc };
  return wanted === 'car' ? { type: 'car', plateEnd: null } : { type: 'commute' };
}

/** Works out the day and the hours to leave and return, from what was said. */
function pickTimes(errands: Errands, defaults: Defaults, workMinutes: Minute) {
  const { today, now, rules } = defaults;
  const { planning } = rules;
  let date = today;
  if (errands.dayOffset !== null) date = addDays(today, errands.dayOffset);
  else if (errands.weekday !== null) {
    date = addDays(today, (errands.weekday - weekday(today) + 7) % 7 || 7);
  } else {
    const times = errands.errands.flatMap((errand) => errand.at ?? []);
    const hasPassed = times.some((at) => at <= now) || (errands.departAt ?? DAY_END) < now;
    if (hasPassed || now >= planning.tomorrowFrom) date = addDays(today, 1);
  }

  const earliest = date === today ? Math.min(roundUp(now, QUARTER), DAY_END - QUARTER) : 0;
  const firstFixed = Math.min(DAY_END, ...errands.errands.flatMap((errand) => errand.at ?? []));
  const lastFixed = Math.max(
    0,
    ...errands.errands.map((e) => (e.at === null ? 0 : e.at + kindOf(rules, e.kind).minutes)),
  );
  // Leave earlier than usual when the first appointment is early.
  const early = Math.max(0, Math.floor((firstFixed - 2 * HOUR) / QUARTER) * QUARTER);
  let departAt = Math.max(earliest, errands.departAt ?? Math.min(planning.departAt, early));
  let returnBy =
    errands.returnBy ??
    clamp(
      Math.max(planning.returnBy, departAt + Math.max(6 * HOUR, workMinutes), lastFixed + 2 * HOUR),
      0,
      DAY_END - 30,
    );
  if (returnBy <= departAt) {
    if (errands.departAt === null && errands.returnBy !== null && returnBy > earliest) {
      departAt = Math.max(earliest, returnBy - 3 * HOUR);
    } else {
      returnBy = Math.min(DAY_END, departAt + 3 * HOUR);
    }
  }
  return { date, departAt, returnBy };
}

/** Turns what the user said into a trip they can check and edit. */
export function createTrip(errands: Errands, defaults: Defaults): Trip {
  const { rules, language } = defaults;
  const held = [...new Set([...defaults.held, ...errands.has])];
  const wanted = addPrerequisites(errands.errands, held, rules);
  const workMinutes = wanted.reduce((sum, errand) => sum + kindOf(rules, errand.kind).minutes, 0);
  const { date, departAt, returnBy } = pickTimes(errands, defaults, workMinutes);
  const stops = wanted.map((errand) => toStop(errand, defaults, departAt, returnBy));

  return {
    id: defaults.newId(),
    name: stops[0]?.name ?? (language === 'fil' ? 'Bagong lakad' : 'New trip'),
    date,
    status: 'planned',
    start: defaults.start,
    departAt,
    returnBy,
    budget: errands.budget,
    ride: pickRide(errands.ride, defaults.ride, rules),
    stops,
    progress: null,
    reminderId: null,
    createdAt: new Date().toISOString(),
  };
}

/** A stop the user still has to place on the map. */
export const needsPlace = (stop: TripStop): boolean => !stop.isNearby && stop.place === null;

export interface Context {
  rules: Rules;
  held: readonly string[];
  lastRideHome: Minute;
  today: IsoDate;
  now: Minute;
  lookup?: LegLookup;
}

/** Items in hand now: what the user owns plus what finished stops gave. */
export function heldItems(trip: Trip, held: readonly string[]): string[] {
  const doneIds = trip.progress?.done.map((item) => item.stopId) ?? [];
  const gained = trip.stops.filter((stop) => doneIds.includes(stop.id)).flatMap((s) => s.gives);
  return [...new Set([...held, ...gained])];
}

/** Things from this trip that the user still has afterwards, such as a certificate. */
export function keptItems(trip: Trip, rules: Rules): string[] {
  return heldItems(trip, []).filter(
    (id) => rules.items.find((item) => item.id === id)?.keeps ?? true,
  );
}

/** Stops added only to get an item are left out once the user has that item. */
export const isPointless = (stop: TripStop, held: readonly string[]): boolean =>
  stop.isAdded && stop.gives.length > 0 && stop.gives.every((item) => held.includes(item));

/** The bookable service of a stop, when it has one. */
const bookingOf = (stop: TripStop, rules: Rules): string | undefined =>
  serviceOf(kindOf(rules, stop.kind), stop.service)?.booking;

/** Office stops where the purpose or the appointment is still unknown. */
export function officeQuestions(trip: Trip, { rules, held }: Pick<Context, 'rules' | 'held'>) {
  return trip.stops.filter((stop) => {
    if (isPointless(stop, held)) return false;
    const isUnclear = stop.service === null && kindOf(rules, stop.kind).services.length > 1;
    const isUnknown =
      bookingOf(stop, rules) !== undefined && stop.appointment === null && !stop.isUnbooked;
    return isUnclear || isUnknown;
  });
}

/** Stops whose office may turn the user away without an appointment. */
export const unbookedStops = (trip: Trip, { rules, held }: Pick<Context, 'rules' | 'held'>) =>
  trip.stops.filter(
    (stop) => stop.isUnbooked && !isPointless(stop, held) && bookingOf(stop, rules) !== undefined,
  );

/** Leaves out added stops that nothing needs any more, then checks again. */
function withoutUnwanted(stops: TripStop[], doneIds: readonly string[]): TripStop[] {
  const kept = stops.filter(
    (stop) =>
      !stop.isAdded ||
      doneIds.includes(stop.id) ||
      stops.some((other) => other.needs.some((item) => stop.gives.includes(item))),
  );
  return kept.length === stops.length ? kept : withoutUnwanted(kept, doneIds);
}

/**
 * Sets what the user does at an office. Stops added only for the old purpose go
 * away, and stops for newly needed things are added.
 */
export function chooseService(
  trip: Trip,
  stopId: string,
  serviceId: string,
  defaults: Pick<Defaults, 'rules' | 'language' | 'start' | 'used' | 'newId' | 'held'>,
): Trip {
  const { rules, held } = defaults;
  let stops = trip.stops.map((stop) => {
    if (stop.id !== stopId) return stop;
    const kind = kindOf(rules, stop.kind);
    const terms = termsOf(kind, serviceId);
    const service = serviceId === OTHER_SERVICE ? OTHER_SERVICE : serviceOf(kind, serviceId)?.id;
    return {
      ...stop,
      service: service ?? null,
      isUnbooked: false,
      needs: [...terms.needs],
      gives: [...terms.gives],
      cost: terms.cost ?? 0,
      isPriced: terms.cost !== null || kind.isFree,
    };
  });

  const doneIds = trip.progress?.done.map((item) => item.stopId) ?? [];
  stops = withoutUnwanted(stops, doneIds);

  for (let index = 0; index < stops.length; index += 1) {
    const stop = stops[index] as TripStop;
    for (const item of stop.needs) {
      const source = rules.items.find((other) => other.id === item)?.from;
      if (!source || held.includes(item) || stops.some((s) => s.gives.includes(item))) continue;
      const service = serviceGiving(kindOf(rules, source), item);
      stops.push(createStop(source, defaults, { must: stop.must, isAdded: true, service }));
    }
  }
  return { ...trip, stops };
}

/** Minute of the trip's day. A trip left running overnight stays at its last minute. */
export function tripMinute(trip: Trip, { today, now }: Pick<Context, 'today' | 'now'>): Minute {
  if (trip.date === today) return now;
  return trip.date < today ? DAY_END : 0;
}

export function toProblem(trip: Trip, context: Context): Problem {
  if (!trip.start) throw new Error('A trip needs a starting place');
  const { progress } = trip;
  const doneIds = progress?.done.map((item) => item.stopId) ?? [];
  const isToday = trip.date === context.today;
  const problem: Problem = {
    rules: context.rules,
    date: trip.date,
    start: trip.start.at,
    end: trip.start.at,
    // Nobody can leave in the past.
    departAt: isToday ? Math.max(trip.departAt, context.now) : trip.departAt,
    returnBy: trip.returnBy,
    lastRideHome: context.lastRideHome,
    budget: trip.budget ?? Number.MAX_SAFE_INTEGER,
    ride: trip.ride,
    held: context.held,
    stops: trip.stops
      .filter((stop) => doneIds.includes(stop.id) || !isPointless(stop, context.held))
      .map((stop) => ({ ...stop, at: stop.isNearby ? null : (stop.place?.at ?? null) })),
  };
  if (!progress) return problem;

  const left = remaining(problem, {
    now: progress.clock,
    at: progress.at.at,
    doneIds,
    held: heldItems(trip, context.held),
    spent: progress.spent,
  });
  const next = trip.stops.find((stop) => stop.id === progress.nextId);
  if (!next || progress.arrivedAt === null) return { ...left, nextId: progress.nextId };

  // Already inside: opening hours and the appointment no longer matter there.
  const { arrivedAt } = progress;
  const start = next.isNearby || !next.place ? left.start : next.place.at;
  return {
    ...left,
    nextId: next.id,
    start,
    departAt: arrivedAt,
    stops: left.stops.map((stop) =>
      stop.id === next.id ? insideNow(stop, start, arrivedAt) : stop,
    ),
  };
}

/** Arriving early still means waiting to be served; closing time no longer applies. */
function insideNow(stop: Stop, start: LatLng, arrivedAt: Minute): Stop {
  const isEarly = stop.appointment !== null && stop.appointment > arrivedAt;
  return {
    ...stop,
    at: stop.at ?? start,
    appointment: isEarly ? stop.appointment : null,
    closedOnHolidays: false,
    hours: stop.hours.map((day) => ({ open: day?.open ?? 0, close: DAY_END * 2 })),
  };
}

/** Plans the trip, or what is left of it when it already started. */
export function solveTrip(trip: Trip, context: Context): PlanResult | null {
  if (!trip.start || trip.stops.some(needsPlace)) return null;
  const problem = toProblem(trip, context);
  if (!trip.progress) return planTrip(problem, context.lookup);

  const now = tripMinute(trip, context);
  const isInside = trip.progress.arrivedAt !== null;
  const solve = (departAt: Minute): PlanResult => {
    if (problem.stops.length === 0) {
      return { ok: true, plan: planHome({ ...problem, departAt }, context.lookup) };
    }
    const result = planTrip({ ...problem, departAt }, context.lookup);
    if (result.ok || isInside || !problem.nextId) return result;
    // Heading there no longer works, so any other order is better than none.
    return planTrip({ ...problem, departAt, nextId: null }, context.lookup);
  };
  /** A running trip goes on even when it can no longer end on time or on budget. */
  const solveOrGoLate = (departAt: Minute): PlanResult => {
    const result = solve(departAt);
    if (result.ok || result.issues.length > 0) return result;
    const relaxed = {
      ...problem,
      departAt,
      returnBy: DAY_END,
      lastRideHome: DAY_END,
      budget: Number.MAX_SAFE_INTEGER,
    };
    const late = planTrip(relaxed, context.lookup);
    return late.ok ? { ...late, isLate: true } : result;
  };

  const planned = solveOrGoLate(problem.departAt);
  if (!planned.ok || isInside) return planned;
  const arriveAt = planned.plan.visits[0]?.arriveAt ?? planned.plan.homeAt;
  // Later than expected on the way: move everything by the delay.
  return now > arriveAt ? solveOrGoLate(problem.departAt + now - arriveAt) : planned;
}

/** Fixes the next stop, so later changes do not swap it while the user travels. */
export function settle(trip: Trip, context: Context): Trip {
  if (!trip.progress) return trip;
  const free = { ...trip, progress: { ...trip.progress, nextId: null, arrivedAt: null } };
  const result = solveTrip(free, context);
  const nextId = result?.ok ? (result.plan.visits[0]?.stopId ?? null) : null;
  return { ...free, progress: { ...free.progress, nextId } };
}

export function startTrip(trip: Trip, context: Context): Trip {
  if (!trip.start) throw new Error('A trip needs a starting place');
  const started: Trip = {
    ...trip,
    date: context.today,
    status: 'active',
    progress: {
      clock: context.now,
      at: trip.start,
      arrivedAt: null,
      nextId: null,
      spent: 0,
      done: [],
      before: null,
    },
  };
  return settle(started, context);
}

function remember({ before: _before, ...progress }: Progress): Progress['before'] {
  return progress;
}

export function arrive(trip: Trip, stopId: string, context: Context): Trip {
  const { progress } = trip;
  if (!progress) return trip;
  const arrivedAt = Math.max(progress.clock, tripMinute(trip, context));
  return {
    ...trip,
    progress: { ...progress, arrivedAt, nextId: stopId, before: remember(progress) },
  };
}

/** Compares the real trip to a stop with the planned one. Short walks say little. */
function measureTravel(trip: Trip, stop: TripStop, context: Context) {
  const { progress } = trip;
  if (!progress || progress.arrivedAt === null || stop.isNearby || !stop.place) return null;
  const road = context.lookup?.(progress.at.at, stop.place.at) ?? null;
  const planned = legBetween(progress.at.at, stop.place.at, trip.ride, context.rules, road);
  const expected = createClock(trip.ride, trip.date, context.rules).travel(progress.clock, planned);
  if (!expected) return null;
  // Rush hour is already in the plan, so it must not be learned twice.
  const plannedMoving = expected.arriveAt - expected.leaveAt - planned.fixed;
  const real = progress.arrivedAt - expected.leaveAt - planned.fixed;
  if (plannedMoving < 10 || real < 5) return null;

  const source = road === null ? ('estimate' as const) : ('road' as const);
  const usual = context.rules.pace[source][trip.ride.type];
  const ratio = clamp((real / plannedMoving) * usual, 0.2, 5);
  return { ride: trip.ride.type, source, ratio };
}

export function finishStop(trip: Trip, stopId: string, context: Context): Trip {
  const stop = trip.stops.find((item) => item.id === stopId);
  const { progress } = trip;
  if (!progress || !stop || progress.arrivedAt === null) return trip;

  const doneAt = Math.max(progress.arrivedAt, tripMinute(trip, context));
  const { arrivedAt } = progress;
  const opens = Math.max(hoursToday(stop, trip.date)?.open ?? 0, stop.appointment ?? 0);
  const leg =
    stop.isNearby || !stop.place
      ? nearbyLeg(context.rules)
      : legBetween(progress.at.at, stop.place.at, trip.ride, context.rules);
  const finished: Trip = {
    ...trip,
    progress: {
      clock: doneAt,
      at: stop.isNearby || !stop.place ? progress.at : stop.place,
      arrivedAt: null,
      nextId: null,
      spent: progress.spent + stop.cost + leg.cost,
      done: [
        ...progress.done,
        {
          stopId,
          arrivedAt,
          startedAt: clamp(opens, arrivedAt, doneAt),
          doneAt,
          travelled: measureTravel(trip, stop, context),
        },
      ],
      before: remember(progress),
    },
  };
  return settle(finished, context);
}

/** Takes back the last "Nandito na" or "Tapos na". */
export function undoStep(trip: Trip): Trip {
  const before = trip.progress?.before;
  return before ? { ...trip, progress: { ...before, before: null } } : trip;
}

export const finishTrip = (trip: Trip): Trip => ({ ...trip, status: 'done' });

/** The same errands again on another day, with nothing done yet. */
export function repeatTrip(trip: Trip, today: IsoDate, now: Minute, newId: () => string): Trip {
  return {
    ...trip,
    id: newId(),
    date: trip.departAt > now ? today : addDays(today, 1),
    status: 'planned',
    stops: trip.stops.map((stop) => ({ ...stop, notBefore: null })),
    progress: null,
    reminderId: null,
    createdAt: new Date().toISOString(),
  };
}

/** Leaves a running trip and forgets its progress. */
export const stopTrip = (trip: Trip): Trip => ({ ...trip, status: 'planned', progress: null });

/** Minutes really spent at each finished stop, by kind. Waiting outside is not counted. */
export function measuredStops(trip: Trip): { kind: string; minutes: number }[] {
  return (trip.progress?.done ?? []).flatMap(({ stopId, arrivedAt, startedAt, doneAt }) => {
    const stop = trip.stops.find((item) => item.id === stopId);
    const minutes = doneAt - (startedAt ?? arrivedAt);
    return stop && minutes >= 2 && minutes <= 720 ? [{ kind: stop.kind, minutes }] : [];
  });
}

export interface MeasuredTravel {
  ride: RideType;
  source: 'estimate' | 'road';
  ratio: number;
}

export const measuredTravels = (trip: Trip): MeasuredTravel[] =>
  (trip.progress?.done ?? []).flatMap(({ travelled }) => travelled ?? []);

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
      date: addDays(context.today, 1),
      status: 'planned',
      departAt: context.rules.planning.departAt,
      returnBy: Math.max(trip.returnBy, context.rules.planning.returnBy),
      stops: movedStops.map((stop) => ({
        ...stop,
        id: newId(),
        notBefore: null,
        appointment: null,
        // The old appointment is for the day that is being left.
        isUnbooked: stop.isUnbooked || stop.appointment !== null,
      })),
      progress: null,
      reminderId: null,
      createdAt: new Date().toISOString(),
    },
  };
}

/** Opening hours of a stop on a date, or null when closed. */
export const hoursToday = (stop: TripStop, date: IsoDate) => stop.hours[weekday(date)] ?? null;
