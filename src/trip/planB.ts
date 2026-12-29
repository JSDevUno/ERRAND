import { type Minute, type Plan, recover, type Recovery, remaining, riskiestStop } from '@/engine';
import type { Trip, TripStop } from './model';
import { branchesNear } from './places';
import { type Context, toProblem } from './trip';

/** Time lost finding out that a place is closed. */
const LOST_MINUTES = 15;

export interface PlanB {
  stop: TripStop;
  arriveAt: Minute;
  decideBy: Minute;
  /** Best way to continue, or null when nothing works. */
  recovery: Recovery | null;
}

/** Other branches of the same office, nearest first. */
export function otherBranches(trip: Trip, stop: TripStop) {
  const from = stop.place?.at ?? trip.start?.at;
  if (!from) return [];
  return branchesNear(stop.kind, from).filter((branch) => branch.name !== stop.place?.name);
}

/** Pretends the riskiest stop fails on arrival and plans the rest again. */
export function makePlanB(trip: Trip, plan: Plan, context: Context): PlanB | null {
  const problem = toProblem(trip, context);
  const risky = riskiestStop(problem, plan);
  const index = plan.visits.findIndex((visit) => visit.stopId === risky?.id);
  const visit = plan.visits[index];
  const stop = trip.stops.find((other) => other.id === risky?.id);
  if (!visit || !stop) return null;

  const before = plan.visits.slice(0, index).map((item) => item.stopId);
  const finished = trip.stops.filter((other) => before.includes(other.id));
  const decideBy = visit.startAt + LOST_MINUTES;
  const left = remaining(problem, {
    now: decideBy,
    at: stop.place?.at ?? problem.start,
    doneIds: before,
    held: [...problem.held, ...finished.flatMap((other) => other.gives)],
    spent:
      finished.reduce((sum, other) => sum + other.cost, 0) +
      plan.visits.slice(0, index + 1).reduce((sum, item) => sum + item.travelCost, 0),
  });
  const [recovery] = recover(left, stop.id, otherBranches(trip, stop), context.lookup);
  return { stop, arriveAt: visit.arriveAt, decideBy, recovery: recovery ?? null };
}
