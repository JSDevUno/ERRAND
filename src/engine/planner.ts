import { MinHeap } from './heap';
import { holidayName } from './holidays';
import {
  createSchedule,
  type Homecoming,
  hoursOn,
  type LegLookup,
  type Schedule,
} from './schedule';
import { DAY_MINUTES } from './time';
import type { Attempt, Issue, Minute, Plan, PlanResult, Problem, Stop, Visit } from './types';

export const MAX_STOPS = 10;

/** Larger than any day, so visiting one more stop always beats getting home sooner. */
const SKIP_PENALTY = DAY_MINUTES * 10;
const MAX_ATTEMPTS = 40;
/** Buffers to try before appointments, largest first. */
const BUFFERS: readonly Minute[] = [120, 90, 60, 45, 30, 20, 10];

/** Problems that can be named without searching. */
export function findIssues(problem: Problem): Issue[] {
  const issues: Issue[] = [];
  if (problem.stops.length > MAX_STOPS) {
    issues.push({ type: 'too-many-stops', max: MAX_STOPS });
  }
  for (const stop of problem.stops) {
    if (!stop.must) continue;
    for (const item of stop.needs) {
      const isAvailable =
        problem.held.includes(item) ||
        problem.stops.some((other) => other.id !== stop.id && other.gives.includes(item));
      if (!isAvailable) issues.push({ type: 'missing-item', stopId: stop.id, item });
    }
    const hours = hoursOn(stop, problem.date, problem.rules);
    if (!hours) {
      const holiday = holidayName(problem.date, problem.rules);
      issues.push({ type: 'closed', stopId: stop.id, holiday });
    } else if (
      stop.appointment !== null &&
      (stop.appointment < hours.open || stop.appointment + stop.duration > hours.close)
    ) {
      issues.push({ type: 'appointment-closed', stopId: stop.id });
    }
    if (stop.appointment !== null && stop.appointment < problem.departAt) {
      issues.push({ type: 'appointment-past', stopId: stop.id });
    }
  }
  return issues;
}

/**
 * Finds the order that visits every required stop, then as many optional stops
 * as fit, then gets home earliest. It arrives early for appointments when it can,
 * even if that means leaving out an optional stop. Among equally good orders it keeps the one
 * that leaves the most room before each appointment.
 */
export function planTrip(problem: Problem, lookup?: LegLookup): PlanResult {
  const issues = findIssues(problem);
  if (issues.length > 0) return { ok: false, issues };

  const schedule = createSchedule(problem, lookup);
  const deadline =
    problem.ride.type === 'commute'
      ? Math.min(problem.returnBy, problem.lastRideHome)
      : problem.returnBy;
  const { appointmentBuffer } = problem.rules.planning;
  const fastest =
    search(problem, schedule, deadline, appointmentBuffer) ??
    search(problem, schedule, deadline, 0);
  if (!fastest) return { ok: false, issues: [] };

  let chosen = fastest;
  if (problem.stops.some((stop) => stop.appointment !== null)) {
    for (const buffer of BUFFERS) {
      const safer = search(problem, schedule, fastest.home.arriveAt, buffer);
      if (safer && safer.visits.length === fastest.visits.length) {
        chosen = safer;
        break;
      }
    }
  }
  return { ok: true, plan: toPlan(problem, schedule, chosen, fastest, deadline) };
}

/** The way home once every stop is done. Always possible, however late it is. */
export function planHome(problem: Problem, lookup?: LegLookup): Plan {
  const schedule = createSchedule({ ...problem, stops: [] }, lookup);
  const { departAt } = problem;
  const home = schedule.goHome(schedule.start, departAt) ?? {
    leaveAt: departAt,
    arriveAt: departAt + schedule.cheapestHome,
    cost: 0,
  };
  return {
    visits: [],
    homeLeaveAt: home.leaveAt,
    homeAt: home.arriveAt,
    homeTravelCost: home.cost,
    travelCost: home.cost,
    totalCost: home.cost,
    skipped: [],
    latestDeparture: departAt,
    expanded: 0,
    attempts: [],
  };
}

interface Node {
  /** One bit per finished stop. */
  mask: number;
  place: number;
  time: Minute;
  cost: number;
  f: number;
  parent: Node | null;
  visit: Visit | null;
  /** Set only on finished trips. */
  home: Homecoming | null;
}

interface Found {
  visits: Visit[];
  home: Homecoming;
  cost: number;
  attempts: Omit<Attempt, 'won'>[];
  expanded: number;
}

/**
 * A*. A state is the set of finished stops and the current place; items held
 * follow from the finished stops. g is the clock. h never overestimates, so the
 * first finished trip taken from the queue is the best one.
 */
function search(
  problem: Problem,
  schedule: Schedule,
  homeBy: Minute,
  buffer: Minute,
): Found | null {
  const { stops } = problem;
  const count = stops.length;
  const mustMask = stops.reduce((mask, stop, i) => (stop.must ? mask | (1 << i) : mask), 0);

  /** h: work still required, or the last fixed appointment, whichever is later. */
  const estimateHome = (mask: number, time: Minute): Minute => {
    let workEnd = time;
    let fixedEnd = 0;
    for (let i = 0; i < count; i += 1) {
      const isLeft = mustMask & (1 << i) && !(mask & (1 << i));
      if (!isLeft) continue;
      workEnd += (schedule.cheapestInto[i] as number) + (stops[i] as Stop).duration;
      fixedEnd = Math.max(fixedEnd, schedule.earliestEnd[i] as number);
    }
    return Math.max(workEnd, fixedEnd) + schedule.cheapestHome;
  };

  /** Bit of the stop the user is already heading to, or 0. */
  const firstMask = stops.reduce((m, stop, i) => (stop.id === problem.nextId ? 1 << i : m), 0);

  const heldAfter = (mask: number): Set<string> =>
    new Set([...problem.held, ...stops.flatMap((stop, i) => (mask & (1 << i) ? stop.gives : []))]);

  const seen = new Map<number, { time: Minute; cost: number }[]>();
  /** Keeps a state only if nothing seen there is both as early and as cheap. */
  const isNew = (mask: number, place: number, time: Minute, cost: number): boolean => {
    const key = mask * (count + 1) + place;
    const labels = seen.get(key) ?? [];
    if (labels.some((label) => label.time <= time && label.cost <= cost)) return false;
    seen.set(key, [...labels.filter((l) => l.time < time || l.cost < cost), { time, cost }]);
    return true;
  };

  const queue = new MinHeap<Node>((a, b) => a.f < b.f || (a.f === b.f && a.cost < b.cost));
  queue.push({
    mask: 0,
    place: schedule.start,
    time: problem.departAt,
    cost: 0,
    f: estimateHome(0, problem.departAt),
    parent: null,
    visit: null,
    home: null,
  });

  const attempts: Found['attempts'] = [];
  let expanded = 0;
  for (let node = queue.pop(); node; node = queue.pop()) {
    if (node.home) {
      return { visits: visitsTo(node), home: node.home, cost: node.cost, attempts, expanded };
    }
    expanded += 1;

    if ((node.mask & mustMask) === mustMask) {
      const home = schedule.goHome(node.place, node.time);
      const cost = node.cost + (home?.cost ?? 0);
      if (home && home.arriveAt <= homeBy && cost <= problem.budget) {
        const skipped = count - bitCount(node.mask);
        queue.push({ ...node, home, cost, f: home.arriveAt + skipped * SKIP_PENALTY });
      }
    }

    const held = heldAfter(node.mask);
    for (let i = 0; i < count; i += 1) {
      const stop = stops[i] as Stop;
      if (node.mask & (1 << i) || !stop.needs.every((item) => held.has(item))) continue;
      if (firstMask && !(node.mask & firstMask) && !(firstMask & (1 << i))) continue;
      const visit = schedule.visit(i, node.place, node.time, buffer);
      if (!visit) continue;

      const mask = node.mask | (1 << i);
      const place = schedule.placeAfter(i, node.place);
      const cost = node.cost + visit.travelCost + stop.cost;
      const f = estimateHome(mask, visit.endAt);
      if (cost > problem.budget || f > homeBy || !isNew(mask, place, visit.endAt, cost)) continue;

      if (attempts.length < MAX_ATTEMPTS) {
        attempts.push({ stopId: stop.id, position: bitCount(node.mask), estimate: f });
      }
      queue.push({ mask, place, time: visit.endAt, cost, f, parent: node, visit, home: null });
    }
  }
  return null;
}

function bitCount(mask: number): number {
  let count = 0;
  for (let rest = mask; rest; rest &= rest - 1) count += 1;
  return count;
}

function visitsTo(goal: Node): Visit[] {
  const visits: Visit[] = [];
  for (let node: Node | null = goal; node; node = node.parent) {
    if (node.visit) visits.unshift(node.visit);
  }
  return visits;
}

/** Latest minute to leave and still finish the same order on time. */
function latestDeparture(
  problem: Problem,
  schedule: Schedule,
  visits: readonly Visit[],
  deadline: Minute,
): Minute {
  const order = visits.map((visit) => problem.stops.findIndex((stop) => stop.id === visit.stopId));
  const works = (departAt: Minute): boolean => {
    let time = departAt;
    let place = schedule.start;
    for (const index of order) {
      const visit = schedule.visit(index, place, time);
      if (!visit) return false;
      time = visit.endAt;
      place = schedule.placeAfter(index, place);
    }
    const home = schedule.goHome(place, time);
    return home !== null && home.arriveAt <= deadline;
  };

  let low = problem.departAt;
  let high = DAY_MINUTES + 1;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (works(middle)) low = middle;
    else high = middle;
  }
  return low;
}

function toPlan(
  problem: Problem,
  schedule: Schedule,
  chosen: Found,
  fastest: Found,
  deadline: Minute,
): Plan {
  const { visits, home } = chosen;
  const visited = new Set(visits.map((visit) => visit.stopId));
  const isWinner = (a: { stopId: string; position: number }): boolean =>
    visits[a.position]?.stopId === a.stopId;
  return {
    visits,
    homeLeaveAt: home.leaveAt,
    homeAt: home.arriveAt,
    homeTravelCost: home.cost,
    travelCost: visits.reduce((sum, visit) => sum + visit.travelCost, home.cost),
    totalCost: chosen.cost,
    skipped: problem.stops.filter((stop) => !visited.has(stop.id)).map((stop) => stop.id),
    latestDeparture: latestDeparture(problem, schedule, visits, deadline),
    expanded: fastest.expanded,
    attempts: [
      ...fastest.attempts.filter((a) => !isWinner(a)).map((a) => ({ ...a, won: false })),
      ...visits.map(({ stopId }, position) => ({
        stopId,
        position,
        estimate: home.arriveAt,
        won: true,
      })),
    ],
  };
}
