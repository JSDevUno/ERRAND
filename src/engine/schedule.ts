import type { BaseRules } from '@/rules/schema';
import { holidayName } from './holidays';
import { createClock, type Leg, legBetween, nearbyLeg } from './ride';
import { weekday } from './time';
import type { LatLng, Minute, OpenHours, Problem, Stop, Visit } from './types';

/** Real driving minutes, when known. Null falls back to the estimate. */
export type LegLookup = (from: LatLng, to: LatLng) => Minute | null;

/** Hours that apply on a date, or null when closed. */
export function hoursOn(stop: Stop, date: string, rules: BaseRules): OpenHours | null {
  if (stop.closedOnHolidays && holidayName(date, rules)) return null;
  return stop.hours[weekday(date)] ?? null;
}

export interface Homecoming {
  leaveAt: Minute;
  arriveAt: Minute;
  cost: number;
}

/** Answers "what happens if I go there now" for one trip. */
export interface Schedule {
  /** Place index of the start. Stops use their own index. */
  readonly start: number;
  /** Null when the visit is impossible. `buffer` is how early to reach an appointment. */
  visit(index: number, from: number, time: Minute, buffer?: Minute): Visit | null;
  goHome(from: number, time: Minute): Homecoming | null;
  /** Where the user is after a stop. Nearby stops do not move them. */
  placeAfter(index: number, from: number): number;
  /** Least minutes needed to reach a stop from anywhere. */
  readonly cheapestInto: readonly Minute[];
  readonly cheapestHome: Minute;
  /** Earliest minute a stop could end, wherever the user is. */
  readonly earliestEnd: readonly Minute[];
}

export function createSchedule(problem: Problem, lookup?: LegLookup): Schedule {
  const { stops, ride, date, rules } = problem;
  const start = stops.length;
  const home = stops.length + 1;
  const clock = createClock(ride, date, rules);
  const hours = stops.map((stop) => hoursOn(stop, date, rules));
  const points: (LatLng | null)[] = [...stops.map((stop) => stop.at), problem.start, problem.end];

  const legs = points.map((from) =>
    points.map((to): Leg => {
      if (!from || !to) return nearbyLeg(rules);
      return legBetween(from, to, ride, rules, lookup?.(from, to) ?? null);
    }),
  );
  const leg = (from: number, to: number): Leg => (legs[from] as Leg[])[to] as Leg;

  const anchors = points.flatMap((point, index) => (point && index !== home ? [index] : []));
  const cheapest = points.map((_, to) =>
    Math.min(
      ...anchors
        .filter((from) => from !== to)
        .map((from) => leg(from, to).moving + leg(from, to).fixed),
    ),
  );

  const earliestStart = (index: number): Minute => {
    const stop = stops[index] as Stop;
    return Math.max(hours[index]?.open ?? 0, stop.appointment ?? 0, stop.notBefore ?? 0);
  };

  return {
    start,
    cheapestInto: cheapest.slice(0, stops.length),
    cheapestHome: cheapest[home] as number,
    earliestEnd: stops.map((stop, index) => earliestStart(index) + stop.duration),
    placeAfter: (index, from) => (stops[index]?.at ? index : from),

    visit(index, from, time, buffer = 0) {
      const stop = stops[index] as Stop;
      const open = hours[index];
      const trip = open && clock.travel(time, leg(from, index));
      if (!open || !trip) return null;
      if (stop.appointment !== null && trip.arriveAt > stop.appointment - buffer) return null;

      const startAt = Math.max(trip.arriveAt, earliestStart(index));
      const endAt = startAt + stop.duration;
      if (endAt > open.close) return null;
      const deadline = stop.appointment ?? open.close - stop.duration;
      return {
        stopId: stop.id,
        ...trip,
        startAt,
        endAt,
        travelCost: leg(from, index).cost,
        slack: deadline - trip.arriveAt,
      };
    },

    goHome(from, time) {
      const trip = clock.travel(time, leg(from, home));
      return trip && { ...trip, cost: leg(from, home).cost };
    },
  };
}
