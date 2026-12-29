import { planTrip } from './planner';
import { hoursOn, type LegLookup } from './schedule';
import { addDays, DAY_MINUTES } from './time';
import { holidayName } from './holidays';
import type { IsoDate, LatLng, Minute, Plan, PlanResult, Problem, Stop } from './types';

/** A change that would make an impossible trip possible. */
export type Fix =
  | { type: 'drop'; stopId: string; plan: Plan }
  | { type: 'later'; returnBy: Minute; plan: Plan }
  | { type: 'budget'; budget: number; plan: Plan }
  | { type: 'shorten'; stopId: string; duration: Minute; plan: Plan };

const ROUND_TO = 5;

const without = (problem: Problem, stopId: string): Problem => {
  const dropped = problem.stops.find((stop) => stop.id === stopId);
  const stops = problem.stops.filter((stop) => stop.id !== stopId);
  const stillGiven = new Set([...problem.held, ...stops.flatMap((stop) => stop.gives)]);
  const lost = dropped?.gives.filter((item) => !stillGiven.has(item)) ?? [];
  return stops.some((stop) => stop.needs.some((item) => lost.includes(item)))
    ? { ...problem, stops: [] }
    : { ...problem, stops };
};

/**
 * Looks for the smallest single change that makes `problem` work.
 * Pass `focus` to ask how one skipped optional stop could still fit.
 */
export function suggestFixes(problem: Problem, focus?: string, lookup?: LegLookup): Fix[] {
  const target: Problem = {
    ...problem,
    nextId: null,
    stops: problem.stops.map((stop) => (stop.id === focus ? { ...stop, must: true } : stop)),
  };
  const fixes: Fix[] = [];

  const later = planTrip({ ...target, returnBy: DAY_MINUTES }, lookup);
  if (later.ok && later.plan.homeAt > target.returnBy) {
    const returnBy = Math.ceil(later.plan.homeAt / ROUND_TO) * ROUND_TO;
    fixes.push({ type: 'later', returnBy, plan: later.plan });
  }

  const richer = planTrip({ ...target, budget: Number.MAX_SAFE_INTEGER }, lookup);
  if (richer.ok && richer.plan.totalCost > target.budget) {
    fixes.push({ type: 'budget', budget: richer.plan.totalCost, plan: richer.plan });
  }

  for (const stop of target.stops) {
    if (stop.duration < 40 || (focus && stop.id !== focus)) continue;
    const duration = Math.ceil(stop.duration / 2 / ROUND_TO) * ROUND_TO;
    const stops = target.stops.map((s) => (s.id === stop.id ? { ...s, duration } : s));
    const shorter = planTrip({ ...target, stops }, lookup);
    if (shorter.ok) {
      fixes.push({ type: 'shorten', stopId: stop.id, duration, plan: shorter.plan });
      break;
    }
  }

  for (const stop of target.stops) {
    if (focus && stop.id !== focus) continue;
    const smaller = without(target, stop.id);
    if (smaller.stops.length === 0) continue;
    const result = planTrip(smaller, lookup);
    if (result.ok) fixes.unshift({ type: 'drop', stopId: stop.id, plan: result.plan });
  }
  return fixes;
}

export interface DayOption {
  date: IsoDate;
  holiday: string | null;
  /** Names of required stops that are closed that day. */
  closed: string[];
  result: PlanResult;
}

/** Tries the same trip on each of the next days. */
export function compareDays(
  problem: Problem,
  from: IsoDate,
  days = 8,
  firstDepartAt = problem.departAt,
  lookup?: LegLookup,
): DayOption[] {
  return Array.from({ length: days }, (_, offset) => {
    const date = addDays(from, offset);
    const closed = problem.stops.filter((stop) => stop.must && !hoursOn(stop, date, problem.rules));
    const departAt = offset === 0 ? firstDepartAt : problem.departAt;
    return {
      date,
      holiday: holidayName(date, problem.rules),
      closed: closed.map((stop) => stop.name),
      result: planTrip({ ...problem, date, departAt }, lookup),
    };
  });
}

export function bestDay(options: readonly DayOption[]): DayOption | null {
  let best: DayOption | null = null;
  let bestScore = Infinity;
  for (const option of options) {
    if (!option.result.ok) continue;
    const { plan } = option.result;
    const score = plan.skipped.length * DAY_MINUTES + plan.homeAt;
    if (score < bestScore) {
      best = option;
      bestScore = score;
    }
  }
  return best;
}

/** The stop whose failure hurts most: others need what it gives, or it is a fixed appointment. */
export function riskiestStop(problem: Problem, plan: Plan): Stop | null {
  let riskiest: Stop | null = null;
  let highest = 0;
  for (const visit of plan.visits) {
    const stop = problem.stops.find((s) => s.id === visit.stopId);
    if (!stop) continue;
    const dependents = problem.stops.filter((s) =>
      s.needs.some((item) => stop.gives.includes(item) && !problem.held.includes(item)),
    ).length;
    const score =
      dependents * 100 +
      (stop.closedOnHolidays ? 40 : 0) +
      (stop.appointment === null ? 0 : 30) +
      Math.max(0, 60 - visit.slack) / 2;
    if (score > highest) {
      riskiest = stop;
      highest = score;
    }
  }
  return riskiest;
}

export interface Progress {
  now: Minute;
  at: LatLng;
  doneIds: readonly string[];
  held: readonly string[];
  spent: number;
}

/** What is left of a trip that already started. */
export function remaining(problem: Problem, progress: Progress): Problem {
  return {
    ...problem,
    start: progress.at,
    departAt: progress.now,
    budget: Math.max(0, problem.budget - progress.spent),
    held: progress.held,
    stops: problem.stops.filter((stop) => !progress.doneIds.includes(stop.id)),
  };
}

export type Recovery =
  | { type: 'branch'; problem: Problem; plan: Plan; branch: Branch }
  | { type: 'return'; problem: Problem; plan: Plan; notBefore: Minute }
  | { type: 'skip'; problem: Problem; plan: Plan };

export interface Branch {
  name: string;
  at: LatLng;
}

/** Ways to continue after a stop turns out closed or offline, best first. */
export function recover(
  problem: Problem,
  stopId: string,
  branches: readonly Branch[],
  lookup?: LegLookup,
): Recovery[] {
  const change = (edit: (stop: Stop) => Stop): Problem => ({
    ...problem,
    // The user is free to go anywhere next.
    nextId: null,
    stops: problem.stops.map((stop) => (stop.id === stopId ? edit(stop) : stop)),
  });
  const found: Recovery[] = [];

  for (const branch of branches) {
    const next = change((stop) => ({ ...stop, name: branch.name, at: branch.at }));
    const result = planTrip(next, lookup);
    if (result.ok) found.push({ type: 'branch', problem: next, plan: result.plan, branch });
  }
  found.sort(
    (a, b) => a.plan.skipped.length - b.plan.skipped.length || a.plan.homeAt - b.plan.homeAt,
  );

  const notBefore = problem.departAt + problem.rules.planning.comeBackAfter;
  const later = change((stop) => ({ ...stop, notBefore }));
  const laterResult = planTrip(later, lookup);
  if (laterResult.ok) {
    found.push({ type: 'return', problem: later, plan: laterResult.plan, notBefore });
  }

  const smaller = { ...dropWithDependents(problem, stopId), nextId: null };
  const smallerResult = planTrip(smaller, lookup);
  if (smallerResult.ok) found.push({ type: 'skip', problem: smaller, plan: smallerResult.plan });
  return found;
}

/** Removes a stop and every stop that can no longer get what it needs. */
export function dropWithDependents(problem: Problem, stopId: string): Problem {
  let stops = problem.stops.filter((stop) => stop.id !== stopId);
  for (;;) {
    const available = new Set([...problem.held, ...stops.flatMap((stop) => stop.gives)]);
    const kept = stops.filter((stop) => stop.needs.every((item) => available.has(item)));
    if (kept.length === stops.length) return { ...problem, stops };
    stops = kept;
  }
}
