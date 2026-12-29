import { recover } from '@/engine';
import { readErrands } from '@/language/reader';
import type { Trip } from '../model';
import { AREAS, branchesNear } from '../places';
import {
  applyRecovery,
  arrive,
  createTrip,
  type Defaults,
  finishStop,
  measuredStops,
  moveToNewTrip,
  needsPlace,
  repeatTrip,
  solveTrip,
  startTrip,
  toProblem,
} from '../trip';

const CUBAO = AREAS[0]!;
const context = { held: ['valid-id'], lastRideHome: 21 * 60 + 30 };
let nextId = 0;
const newId = (): string => `id-${(nextId += 1)}`;
const defaults: Defaults = {
  language: 'fil',
  today: '2027-01-05',
  now: 7 * 60,
  start: CUBAO,
  ride: { type: 'commute' },
  held: context.held,
  learned: {},
  newId,
};
const passport = (): Trip =>
  createTrip(readErrands('DFA ng 2 PM, tapos parcel, tapos kain'), defaults);
const planOf = (trip: Trip) => {
  const result = solveTrip(trip, context);
  if (!result?.ok) throw new Error(`No plan ${JSON.stringify(result)}`);
  return result.plan;
};
const kinds = (trip: Trip): string[] =>
  planOf(trip).visits.map((visit) => trip.stops.find((s) => s.id === visit.stopId)!.kind);

describe('createTrip', () => {
  it('goes from one sentence to a complete plan', () => {
    const order = kinds(passport());
    expect([...order].sort()).toEqual(['atm', 'dfa', 'meal', 'parcel', 'psa']);
    expect(order.indexOf('atm')).toBeLessThan(order.indexOf('psa'));
  });

  it('picks the next matching weekday, never today', () => {
    expect(createTrip(readErrands('Sa Martes, bangko'), defaults).date).toBe('2027-01-12');
    expect(createTrip(readErrands('Sa Sabado, simbahan'), defaults).date).toBe('2027-01-09');
    expect(createTrip(readErrands('Bukas, simbahan'), defaults).date).toBe('2027-01-06');
  });

  it('leaves from now when it is already late in the morning', () => {
    const trip = createTrip(readErrands('grocery'), { ...defaults, now: 10 * 60 + 7 });
    expect(trip.departAt).toBe(10 * 60 + 15);
  });

  it('uses the time learned from earlier trips', () => {
    const trip = createTrip(readErrands('grocery'), { ...defaults, learned: { grocery: 35 } });
    expect(trip.stops[0]?.duration).toBe(35);
  });

  it('asks for a place it cannot guess', () => {
    const trip = createTrip(readErrands('dentista'), defaults);
    expect(needsPlace(trip.stops[0]!)).toBe(true);
    expect(solveTrip(trip, context)).toBeNull();
  });

  it('drops the PSA once the birth certificate is in hand', () => {
    const trip = passport();
    const held = ['valid-id', 'birth-cert', 'cash'];
    const ids = toProblem(trip, { ...context, held }).stops.map((stop) => stop.name);
    expect(ids).toEqual(['DFA', 'Parcel', 'Kain']);
  });
});

describe('a trip in progress', () => {
  it('runs from start to finish and records real times', () => {
    let trip = startTrip(passport(), 8 * 60);
    let clock = 8 * 60;
    for (let i = 0; i < 5; i += 1) {
      const plan = planOf(trip);
      const visit = plan.visits[0]!;
      trip = arrive(trip, visit.arriveAt);
      clock = visit.endAt;
      trip = finishStop(trip, visit.stopId, plan, clock);
    }
    expect(planOf(trip).visits).toEqual([]);
    expect(planOf(trip).homeAt).toBeGreaterThan(clock);
    expect(measuredStops(trip)).toHaveLength(5);
  });

  it('replans to another PSA after the first is closed', () => {
    let trip = startTrip(passport(), 8 * 60);
    while (kinds(trip)[0] !== 'psa') {
      const plan = planOf(trip);
      const visit = plan.visits[0]!;
      trip = finishStop(trip, visit.stopId, plan, visit.endAt);
    }
    const psa = trip.stops.find((stop) => stop.kind === 'psa')!;
    const others = branchesNear('psa', CUBAO.at).slice(1);
    const [first] = recover(toProblem(trip, context), psa.id, others);
    expect(first?.type).toBe('branch');
    const changed = applyRecovery(trip, psa.id, first!);
    expect(changed.stops.find((stop) => stop.id === psa.id)?.place?.name).not.toBe(psa.place?.name);
    expect(planOf(changed).visits.length).toBe(planOf(trip).visits.length);
  });

  it('repeats a finished trip with nothing done', () => {
    const again = repeatTrip(startTrip(passport(), 480), '2027-02-01', 9 * 60, newId);
    expect(again).toMatchObject({ status: 'planned', progress: null, date: '2027-02-02' });
    expect(repeatTrip(passport(), '2027-02-01', 60, newId).date).toBe('2027-02-01');
  });

  it('moves a stop and what depends on it to a new trip', () => {
    const trip = passport();
    const psa = trip.stops.find((stop) => stop.kind === 'psa')!;
    const { today, later } = moveToNewTrip(trip, psa.id, context, newId);
    expect(today.stops.map((stop) => stop.kind).sort()).toEqual(['atm', 'meal', 'parcel']);
    expect(later.stops.map((stop) => stop.kind).sort()).toEqual(['atm', 'dfa', 'psa']);
    expect(solveTrip(later, context)?.ok).toBe(true);
    expect(later.date).toBe('2027-01-06');
  });
});
