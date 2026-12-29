import fc from 'fast-check';

import { findIssues, MAX_STOPS, planHome, planTrip } from '../planner';
import type { Plan, Problem, Ride, Stop } from '../types';
import { bruteForce } from './bruteForce';
import { CUBAO, everyDay, hm, passportTrip, problem, RULES, stop } from './fixtures';

const solve = (trip: Problem): Plan => {
  const result = planTrip(trip);
  if (!result.ok) throw new Error(`No plan: ${JSON.stringify(result.issues)}`);
  return result.plan;
};
const order = (plan: Plan): string[] => plan.visits.map((visit) => visit.stopId);

describe('planTrip', () => {
  it('gets cash, then the birth certificate, then goes to the DFA on time', () => {
    const plan = solve(passportTrip());
    const ids = order(plan);
    expect(ids).toHaveLength(5);
    expect(ids.indexOf('atm')).toBeLessThan(ids.indexOf('psa'));
    expect(ids.indexOf('psa')).toBeLessThan(ids.indexOf('dfa'));
    const dfa = plan.visits.find((visit) => visit.stopId === 'dfa');
    expect(dfa?.arriveAt).toBeLessThanOrEqual(hm(14));
    expect(dfa?.startAt).toBe(hm(14));
    expect(plan.homeAt).toBeLessThanOrEqual(hm(18));
  });

  it('adds up every peso', () => {
    const trip = passportTrip();
    const plan = solve(trip);
    const fees = trip.stops.reduce((sum, item) => sum + item.cost, 0);
    expect(plan.totalCost).toBe(fees + plan.travelCost);
  });

  it('never overlaps two stops', () => {
    const plan = solve(passportTrip());
    plan.visits.slice(1).forEach((visit, index) => {
      expect(visit.leaveAt).toBeGreaterThanOrEqual(plan.visits[index]!.endAt);
    });
  });

  it('skips an optional stop that does not fit but keeps the required ones', () => {
    const optional = stop('grocery', { must: false, duration: 240 });
    const trip = passportTrip();
    const plan = solve({ ...trip, stops: [...trip.stops, optional] });
    expect(plan.skipped).toEqual(['grocery']);
    expect(order(plan)).toHaveLength(5);
  });

  it('leaves room before an appointment when it costs nothing', () => {
    const dfa = solve(passportTrip()).visits.find((visit) => visit.stopId === 'dfa');
    expect(dfa?.slack).toBeGreaterThanOrEqual(45);
  });

  it('drops an optional stop rather than risk an appointment', () => {
    const trip = problem([
      stop('work', { duration: 60, appointment: hm(10) }),
      stop('coffee', { duration: 110, must: false, hours: everyDay(hm(7), hm(10)) }),
    ]);
    expect(solve(trip).skipped).toEqual(['coffee']);
  });

  it('waits for opening time', () => {
    const plan = solve(problem([stop('shop', { hours: everyDay(hm(10), hm(20)) })]));
    expect(plan.visits[0]?.startAt).toBe(hm(10));
  });

  it('refuses a visit that would end after closing', () => {
    const trip = problem([stop('shop', { hours: everyDay(hm(8), hm(8, 20)), duration: 30 })]);
    expect(planTrip(trip)).toEqual({ ok: false, issues: [] });
  });

  it('refuses a plan over budget', () => {
    expect(planTrip(problem([stop('fee', { cost: 500 })], { budget: 499 })).ok).toBe(false);
    expect(planTrip(problem([stop('fee', { cost: 500 })], { budget: 500 })).ok).toBe(true);
  });

  it('gets commuters home before the last ride', () => {
    const late = problem([stop('late', { hours: everyDay(hm(21), hm(23)), duration: 60 })], {
      returnBy: hm(23, 30),
    });
    expect(planTrip(late).ok).toBe(false);
    expect(planTrip({ ...late, ride: { type: 'motor', cc: 155 } }).ok).toBe(true);
  });

  it('handles a trip with no stops', () => {
    expect(solve(problem([])).visits).toEqual([]);
  });

  it('reports the latest departure that still works, to the minute', () => {
    const trip = passportTrip();
    const { latestDeparture } = solve(trip);
    expect(planTrip({ ...trip, departAt: latestDeparture }).ok).toBe(true);
    expect(latestDeparture).toBeGreaterThanOrEqual(trip.departAt);
  });

  it('marks exactly one winning attempt per stop', () => {
    const plan = solve(passportTrip());
    const winners = plan.attempts.filter((attempt) => attempt.won);
    expect(winners.map((attempt) => attempt.stopId)).toEqual(order(plan));
  });
});

describe('findIssues', () => {
  it('names a missing requirement', () => {
    const trip = passportTrip({ held: [] });
    expect(findIssues(trip)).toEqual([{ type: 'missing-item', stopId: 'dfa', item: 'valid-id' }]);
  });

  it('knows offices close on a holiday', () => {
    const issues = findIssues(passportTrip({ date: '2026-12-30' }));
    expect(issues).toContainEqual({ type: 'closed', stopId: 'dfa', holiday: 'Rizal Day' });
  });

  it('names an appointment outside opening hours', () => {
    const trip = problem([stop('office', { hours: everyDay(hm(8), hm(17)), appointment: hm(18) })]);
    expect(findIssues(trip)).toEqual([{ type: 'appointment-closed', stopId: 'office' }]);
  });

  it('keeps the stop the user is already heading to in first place', () => {
    const trip = problem([stop('near'), stop('next', { duration: 60 })]);
    expect(order(solve({ ...trip, nextId: 'next' }))[0]).toBe('next');
    expect(order(solve({ ...trip, nextId: 'gone' }))).toHaveLength(2);
  });

  it('always has a way home, even past the deadline', () => {
    const late = problem([], { departAt: hm(23, 50), returnBy: hm(18) });
    expect(planHome(late).homeAt).toBeGreaterThanOrEqual(hm(23, 50));
  });

  it('limits the number of stops', () => {
    const stops = Array.from({ length: MAX_STOPS + 1 }, (_, i) => stop(`s${i}`));
    expect(findIssues(problem(stops))).toContainEqual({ type: 'too-many-stops', max: MAX_STOPS });
  });
});

const near = fc
  .tuple(fc.integer({ min: -8, max: 8 }), fc.integer({ min: -8, max: 8 }))
  .map(([x, y]) => ({ lat: CUBAO.lat + x * 0.008, lng: CUBAO.lng + y * 0.008 }));

const ride: fc.Arbitrary<Ride> = fc.oneof(
  fc.constant<Ride>({ type: 'commute' }),
  fc.constantFrom(155, 400).map((cc): Ride => ({ type: 'motor', cc })),
  fc.integer({ min: 0, max: 9 }).map((plateEnd): Ride => ({ type: 'car', plateEnd })),
);

const randomStop = (index: number): fc.Arbitrary<Stop> =>
  fc
    .record({
      at: fc.option(near, { freq: 3 }),
      open: fc.integer({ min: 6, max: 13 }),
      length: fc.integer({ min: 2, max: 10 }),
      duration: fc.integer({ min: 1, max: 12 }).map((n) => n * 10),
      cost: fc.integer({ min: 0, max: 400 }),
      must: fc.boolean(),
      appointment: fc.option(
        fc.integer({ min: 9, max: 16 }).map((h) => hm(h)),
        { freq: 1 },
      ),
      need: fc.option(fc.constantFrom('a', 'b'), { freq: 1 }),
      give: fc.option(fc.constantFrom('a', 'b'), { freq: 1 }),
    })
    .map(({ open, length, need, give, ...rest }) =>
      stop(`s${index}`, {
        ...rest,
        hours: everyDay(hm(open), hm(open + length)),
        needs: need ? [need] : [],
        gives: give ? [give] : [],
      }),
    );

describe('A* against brute force', () => {
  it('always finds the best answer', () => {
    let solved = 0;
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 6 }).chain((n) =>
          fc.record({
            stops: fc.tuple(...Array.from({ length: n }, (_, i) => randomStop(i))),
            ride,
            budget: fc.integer({ min: 200, max: 2500 }),
            returnBy: fc.integer({ min: 12, max: 23 }).map((h) => hm(h)),
            departAt: fc.integer({ min: 5, max: 10 }).map((h) => hm(h, 15)),
          }),
        ),
        ({ stops, ...change }) => {
          const trip = problem(stops, change);
          const result = planTrip(trip);
          const best = bruteForce(trip, RULES.planning.appointmentBuffer) ?? bruteForce(trip, 0);
          if (!best) {
            expect(result.ok).toBe(false);
            return;
          }
          solved += 1;
          if (!result.ok) throw new Error(`A* missed a plan: ${JSON.stringify(best)}`);
          expect({ visited: result.plan.visits.length, homeAt: result.plan.homeAt }).toEqual(best);
          expect(result.plan.totalCost).toBeLessThanOrEqual(trip.budget);
        },
      ),
      { numRuns: 3000, seed: 20261229 },
    );
    expect(solved).toBeGreaterThan(300);
  });

  it('solves the largest trip quickly', () => {
    const stops = Array.from({ length: MAX_STOPS }, (_, i) =>
      stop(`s${i}`, {
        at: { lat: CUBAO.lat + ((i * 7) % 5) * 0.01, lng: CUBAO.lng + ((i * 3) % 4) * 0.01 },
        must: i % 2 === 0,
        duration: 45,
      }),
    );
    const started = performance.now();
    planTrip(problem(stops, { budget: 5000 }));
    expect(performance.now() - started).toBeLessThan(2000);
  });
});
