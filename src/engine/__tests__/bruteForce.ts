import { hoursOn } from '../schedule';
import { createClock, legBetween, nearbyLeg } from '../ride';
import type { LatLng, Problem, Stop } from '../types';

export interface Answer {
  visited: number;
  homeAt: number;
}

/** Tries every order of every subset. Slow, simple, and written apart from A*. */
export function bruteForce(problem: Problem, buffer: number): Answer | null {
  const clock = createClock(problem.ride, problem.date, problem.rules);
  const deadline =
    problem.ride.type === 'commute'
      ? Math.min(problem.returnBy, problem.lastRideHome)
      : problem.returnBy;
  let best: Answer | null = null;

  const walk = (at: LatLng, time: number, cost: number, held: string[], left: Stop[]): void => {
    if (left.every((stop) => !stop.must)) {
      const leg = legBetween(at, problem.end, problem.ride, problem.rules);
      const home = clock.travel(time, leg);
      if (home && home.arriveAt <= deadline && cost + leg.cost <= problem.budget) {
        const visited = problem.stops.length - left.length;
        const isBetter =
          !best ||
          visited > best.visited ||
          (visited === best.visited && home.arriveAt < best.homeAt);
        if (isBetter) best = { visited, homeAt: home.arriveAt };
      }
    }
    for (const stop of left) {
      const open = hoursOn(stop, problem.date, problem.rules);
      if (!open || !stop.needs.every((item) => held.includes(item))) continue;
      const leg = stop.at
        ? legBetween(at, stop.at, problem.ride, problem.rules)
        : nearbyLeg(problem.rules);
      const trip = clock.travel(time, leg);
      if (!trip) continue;
      if (stop.appointment !== null && trip.arriveAt > stop.appointment - buffer) continue;
      const startAt = Math.max(
        trip.arriveAt,
        open.open,
        stop.appointment ?? 0,
        stop.notBefore ?? 0,
      );
      const spent = cost + leg.cost + stop.cost;
      if (startAt + stop.duration > open.close || spent > problem.budget) continue;
      walk(
        stop.at ?? at,
        startAt + stop.duration,
        spent,
        [...held, ...stop.gives],
        left.filter((other) => other !== stop),
      );
    }
  };

  walk(problem.start, problem.departAt, 0, [...problem.held], [...problem.stops]);
  return best;
}
