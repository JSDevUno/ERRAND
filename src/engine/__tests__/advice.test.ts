import {
  bestDay,
  compareDays,
  dropWithDependents,
  recover,
  remaining,
  riskiestStop,
  suggestFixes,
} from '../advice';
import { planTrip } from '../planner';
import { CUBAO, hm, passportTrip, problem, stop } from './fixtures';

const PASAY = { name: 'PSA Pasay', at: { lat: 14.5445, lng: 120.9895 } };

describe('suggestFixes', () => {
  it('offers fixes that really work', () => {
    const trip = problem([stop('a', { duration: 300 }), stop('b', { duration: 300 })], {
      returnBy: hm(15),
    });
    expect(planTrip(trip).ok).toBe(false);
    const fixes = suggestFixes(trip);
    expect(fixes.map((fix) => fix.type)).toEqual(expect.arrayContaining(['drop', 'later']));
    for (const fix of fixes) {
      if (fix.type === 'later') expect(planTrip({ ...trip, returnBy: fix.returnBy }).ok).toBe(true);
    }
  });

  it('explains how one skipped stop could fit', () => {
    const base = passportTrip();
    const grocery = stop('grocery', { must: false, duration: 180 });
    const trip = { ...base, stops: [...base.stops, grocery] };
    const later = suggestFixes(trip, 'grocery').find((fix) => fix.type === 'later');
    expect(later?.type === 'later' && later.returnBy).toBeGreaterThan(trip.returnBy);
  });

  it('keeps other optional stops when making room for one', () => {
    const trip = problem(
      [stop('a'), stop('gym', { must: false, duration: 75 }), stop('shop', { must: false })],
      { returnBy: hm(9, 50) },
    );
    const drop = suggestFixes(trip, 'shop').find((fix) => fix.type === 'drop');
    expect(drop?.plan.visits.map((visit) => visit.stopId)).toContain('gym');
  });

  it('asks for the exact extra budget', () => {
    const fixes = suggestFixes(problem([stop('fee', { cost: 900 })], { budget: 500 }));
    expect(fixes).toContainEqual(expect.objectContaining({ type: 'budget', budget: 900 }));
  });

  it('never suggests dropping a stop that another one needs', () => {
    const fixes = suggestFixes(passportTrip({ returnBy: hm(12) }));
    const dropped = fixes.flatMap((fix) => (fix.type === 'drop' ? [fix.stopId] : []));
    expect(dropped).not.toContain('psa');
  });
});

describe('compareDays', () => {
  it('skips holidays and weekends for offices', () => {
    const days = compareDays(passportTrip(), '2026-12-29');
    const possible = days.filter((day) => day.result.ok).map((day) => day.date);
    expect(possible).toEqual(['2026-12-29', '2027-01-04', '2027-01-05']);
    expect(days[1]?.holiday).toBe('Rizal Day');
    expect(bestDay(days)?.date).toBe('2026-12-29');
  });

  it('returns nothing when no day works', () => {
    const never = problem([stop('x', { hours: Array(7).fill(null) })]);
    expect(bestDay(compareDays(never, '2027-01-04'))).toBeNull();
  });
});

describe('recovery', () => {
  const trip = passportTrip();
  const result = planTrip(trip);
  if (!result.ok) throw new Error('fixture must have a plan');

  it('names the stop the others depend on', () => {
    expect(['psa', 'atm']).toContain(riskiestStop(trip, result.plan)?.id);
  });

  it('moves to another branch and still reaches the DFA', () => {
    const left = remaining(trip, {
      now: hm(9, 5),
      at: trip.stops[2]!.at!,
      doneIds: ['atm'],
      held: ['valid-id', 'cash'],
      spent: 0,
    });
    const options = recover(left, 'psa', [PASAY]);
    expect(options[0]).toMatchObject({ type: 'branch', branch: { name: 'PSA Pasay' } });
    expect(options.map((option) => option.type)).toContain('skip');
    for (const option of options) expect(planTrip(option.problem).ok).toBe(true);
  });

  it('drops what can no longer be done', () => {
    const left = dropWithDependents(trip, 'psa');
    expect(left.stops.map((item) => item.id)).toEqual(['parcel', 'meal', 'atm']);
  });

  it('keeps only unfinished stops and the money left', () => {
    const left = remaining(trip, {
      now: hm(10),
      at: CUBAO,
      doneIds: ['atm', 'psa'],
      held: ['cash', 'birth-cert', 'valid-id'],
      spent: 300,
    });
    expect(left).toMatchObject({ departAt: hm(10), budget: 1700 });
    expect(left.stops).toHaveLength(3);
  });
});
