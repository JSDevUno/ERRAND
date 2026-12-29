import { type Minute, type Plan, recover, type Recovery, remaining, riskiestStop } from '@/engine';
import type { BaseRules } from '@/rules/schema';
import type { Trip, TripStop } from './model';
import { type Branch, branchesNear } from './places';
import { type Context, toProblem } from './trip';

export interface PlanB {
  stop: TripStop;
  arriveAt: Minute;
  decideBy: Minute;
  /** Best way to continue, or null when nothing works. */
  recovery: Recovery | null;
}

/** Other branches of the same office, nearest first. */
export function otherBranches(
  trip: Trip,
  stop: TripStop,
  rules: BaseRules,
  used: readonly Branch[],
): Branch[] {
  const from = stop.place?.at ?? trip.start?.at;
  if (!from) return [];
  return branchesNear(stop.kind, from, rules, used).filter(
    (branch) => branch.name !== stop.place?.name,
  );
}

/** Pretends the riskiest stop fails on arrival and plans the rest again. */
export function makePlanB(
  trip: Trip,
  plan: Plan,
  context: Context,
  used: readonly Branch[],
): PlanB | null {
  const problem = toProblem(trip, context);
  const risky = riskiestStop(problem, plan);
  const index = plan.visits.findIndex((visit) => visit.stopId === risky?.id);
  const visit = plan.visits[index];
  const stop = trip.stops.find((other) => other.id === risky?.id);
  if (!visit || !stop) return null;

  const before = plan.visits.slice(0, index).map((item) => item.stopId);
  const finished = trip.stops.filter((other) => before.includes(other.id));
  const decideBy = visit.startAt + context.rules.planning.lostWhenClosed;
  const left = remaining(problem, {
    now: decideBy,
    at: stop.place?.at ?? problem.start,
    doneIds: before,
    held: [...problem.held, ...finished.flatMap((other) => other.gives)],
    spent:
      finished.reduce((sum, other) => sum + other.cost, 0) +
      plan.visits.slice(0, index + 1).reduce((sum, item) => sum + item.travelCost, 0),
  });
  const [recovery] = recover(
    left,
    stop.id,
    otherBranches(trip, stop, context.rules, used),
    context.lookup,
  );
  return { stop, arriveAt: visit.arriveAt, decideBy, recovery: recovery ?? null };
}
