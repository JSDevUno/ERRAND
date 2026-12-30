import { recover } from '@/engine';
import { readErrands } from '@/language/reader';
import { bundledRules, combineRules, NO_VALUES } from '@/rules/rules';
import { type Trip, tripSchema, tripStopSchema } from '../model';
import { areasIn, branchesNear, usedPlaces } from '../places';
import { makePlanB } from '../planB';
import {
  applyRecovery,
  arrive,
  type Context,
  chooseService,
  createTrip,
  officeQuestions,
  unbookedStops,
  type Defaults,
  finishStop,
  keptItems,
  measuredStops,
  measuredTravels,
  moveToNewTrip,
  needsPlace,
  repeatTrip,
  settle,
  solveTrip,
  startTrip,
  toProblem,
  translateTrip,
  undoStep,
} from '../trip';

const RULES = combineRules(bundledRules, NO_VALUES);
const CUBAO = areasIn(RULES)[0]!;
const TODAY = '2027-01-05';
const h = (hour: number, minute = 0): number => hour * 60 + minute;
const at = (now: number, change: Partial<Context> = {}): Context => ({
  rules: RULES,
  held: ['valid-id'],
  lastRideHome: h(21, 30),
  today: TODAY,
  now,
  ...change,
});
let nextId = 0;
const newId = (): string => `id-${(nextId += 1)}`;
const defaults: Defaults = {
  rules: RULES,
  language: 'fil',
  today: TODAY,
  now: h(7),
  start: CUBAO,
  ride: { type: 'commute' },
  held: ['valid-id'],
  used: [],
  newId,
};
const make = (sentence: string, change: Partial<Defaults> = {}): Trip =>
  createTrip(readErrands(sentence, RULES), { ...defaults, ...change });
const passport = (): Trip => make('DFA ng 2 PM, tapos parcel, tapos kain');
const planOf = (trip: Trip, context = at(h(7))) => {
  const result = solveTrip(trip, context);
  if (!result?.ok) throw new Error(`No plan ${JSON.stringify(result)}`);
  return result.plan;
};
const kindOfStop = (trip: Trip, id: string | undefined) =>
  trip.stops.find((stop) => stop.id === id)?.kind;
const kinds = (trip: Trip, context?: Context) =>
  planOf(trip, context).visits.map((visit) => kindOfStop(trip, visit.stopId));

/** Does the next stop exactly as planned. */
function doNext(trip: Trip, now: number): { trip: Trip; now: number } {
  const visit = planOf(trip, at(now)).visits[0]!;
  const arrived = arrive(trip, visit.stopId, at(Math.max(now, visit.arriveAt)));
  return { trip: finishStop(arrived, visit.stopId, at(visit.endAt)), now: visit.endAt };
}

describe('translateTrip', () => {
  it('follows the language but keeps names the user typed', () => {
    const typed = make('Tapos kain, sundo kay Ana');
    const english = translateTrip(typed, RULES, 'en');
    expect(english.name).toBe('Meal');
    expect(english.stops.map((stop) => stop.name)).toContain('Meal');
    expect(english.stops.map((stop) => stop.name).join()).toMatch(/Ana/);
    expect(translateTrip(english, RULES, 'fil')).toEqual(typed);
  });
});

describe('createTrip', () => {
  it('goes from one sentence to a complete plan', () => {
    const order = kinds(passport());
    expect([...order].sort()).toEqual(['atm', 'dfa', 'meal', 'parcel', 'psa']);
    expect(order.indexOf('atm')).toBeLessThan(order.indexOf('psa'));
  });

  it.each([
    ['Sa Martes, botika', '2027-01-12'],
    ['Sa Sabado, simbahan', '2027-01-09'],
    ['Bukas, simbahan', '2027-01-06'],
  ])('picks the day for "%s"', (sentence, date) => {
    expect(make(sentence).date).toBe(date);
  });

  it('plans for tomorrow when it is late, or the time given has passed', () => {
    expect(make('grocery', { now: h(21) }).date).toBe('2027-01-06');
    expect(make('Botika ng 9 AM', { now: h(13) }).date).toBe('2027-01-06');
    expect(make('Ngayon, grocery', { now: h(20, 30) }).date).toBe(TODAY);
  });

  it('leaves early enough for an early appointment', () => {
    const trip = make('Bukas, gym ng 6 AM');
    expect(trip.departAt).toBe(h(4));
    expect(trip.returnBy).toBeGreaterThan(trip.departAt);
  });

  it.each([
    'Uwi bago 7 AM. Botika.',
    'Alis ng 6 PM, uwi ng 5 PM. Botika.',
    'Ngayon, botika',
    'Alis ng 11 PM. Botika.',
  ])('never returns before leaving: %s', (sentence) => {
    for (const now of [0, h(7), h(12), h(19), h(23, 59)]) {
      const trip = make(sentence, { now });
      expect(trip.returnBy).toBeGreaterThan(trip.departAt);
      expect(tripSchema.safeParse(trip).success).toBe(true);
    }
  });

  it('believes the user over a usual closing time, but not for offices', () => {
    const late = make('Bukas, meeting ng 10 ng gabi');
    expect(late.stops[0]?.hours[3]?.close).toBe(h(24));
    const office = make('Bukas, PSA ng 7 ng gabi', { held: ['cash', 'valid-id'] });
    expect(solveTrip(office, at(h(7), { held: ['cash', 'valid-id'] }))).toMatchObject({
      ok: false,
      issues: [{ type: 'appointment-closed' }],
    });
  });

  it('asks for a place it cannot guess, then remembers it', () => {
    const trip = make('dentista');
    expect(needsPlace(trip.stops[0]!)).toBe(true);
    expect(solveTrip(trip, at(h(7)))).toBeNull();
    const placed = { ...trip, stops: [{ ...trip.stops[0]!, place: CUBAO }] };
    const again = make('dentista', { used: usedPlaces([placed]) });
    expect(again.stops[0]?.place?.name).toBe(CUBAO.name);
  });

  it('leaves out the PSA once the birth certificate is in hand', () => {
    const held = ['valid-id', 'birth-cert', 'cash'];
    const names = toProblem(passport(), at(h(7), { held })).stops.map((stop) => stop.name);
    expect(names).toEqual(['DFA', 'Parcel', 'Kain']);
  });
});

describe("today's clock", () => {
  it('does not plan to leave in the past', () => {
    const trip = make('botika');
    expect(planOf(trip, at(h(10))).visits[0]?.leaveAt).toBeGreaterThanOrEqual(h(10));
    expect(planOf({ ...trip, date: '2027-01-07' }, at(h(10))).visits[0]?.leaveAt).toBe(h(8));
  });

  it('says so when it is already too late for the appointment', () => {
    expect(solveTrip(passport(), at(h(14, 30)))?.ok).toBe(false);
  });
});

describe('a trip in progress', () => {
  it('runs from start to finish and records real times', () => {
    let state = { trip: startTrip(passport(), at(h(8))), now: h(8) };
    for (let i = 0; i < 5; i += 1) state = doNext(state.trip, state.now);
    expect(tripSchema.safeParse(state.trip).success).toBe(true);
    const plan = planOf(state.trip, at(state.now));
    expect(plan.visits).toEqual([]);
    expect(plan.homeAt).toBeGreaterThan(state.now);
    expect(measuredStops(state.trip)).toHaveLength(5);
    expect(keptItems(state.trip, RULES)).toEqual(['birth-cert']);
  });

  it('can always go home, even long after the planned time', () => {
    let state = { trip: startTrip(make('botika'), at(h(8))), now: h(8) };
    state = doNext(state.trip, state.now);
    for (const now of [h(18, 1), h(22), h(23, 59)]) {
      expect(planOf(state.trip, at(now)).homeAt).toBeGreaterThanOrEqual(now);
    }
  });

  it('goes on when the return time has passed, and says it is late', () => {
    const trip = startTrip({ ...make('botika, grocery'), returnBy: h(11) }, at(h(8)));
    expect(solveTrip(trip, at(h(12)))).toMatchObject({ ok: true, isLate: true });
    expect(solveTrip({ ...trip, progress: null }, at(h(12)))?.ok).toBe(false);
  });

  it('keeps the same next stop while the user is on the way', () => {
    const trip = startTrip(passport(), at(h(8)));
    const next = trip.progress?.nextId;
    for (let now = h(8); now <= h(8, 30); now += 5) {
      expect(planOf(trip, at(now)).visits[0]?.stopId).toBe(next);
    }
  });

  it('moves the plan when the user is late on the way', () => {
    const trip = startTrip(make('botika'), at(h(8)));
    expect(planOf(trip, at(h(9))).visits[0]?.arriveAt).toBeGreaterThanOrEqual(h(9));
  });

  it('does not add travel again after arriving', () => {
    const trip = startTrip(make('botika'), at(h(8)));
    const id = trip.progress!.nextId!;
    const inside = arrive(trip, id, at(h(8, 25)));
    expect(planOf(inside, at(h(8, 30))).visits[0]).toMatchObject({ arriveAt: h(8, 25) });
  });

  it('lets a late arrival be finished, past closing or the appointment', () => {
    const base = make('Bukas, dentista ng 9 AM');
    const placed = { ...base, date: TODAY, stops: [{ ...base.stops[0]!, place: CUBAO }] };
    const trip = startTrip(placed, at(h(8)));
    const inside = arrive(trip, placed.stops[0]!.id, at(h(9, 40)));
    expect(planOf(inside, at(h(9, 45))).visits).toHaveLength(1);
    expect(finishStop(inside, placed.stops[0]!.id, at(h(10, 30))).progress?.done).toHaveLength(1);
  });

  it('undoes one wrong tap', () => {
    const trip = startTrip(make('botika'), at(h(8)));
    const id = trip.progress!.nextId!;
    const inside = arrive(trip, id, at(h(8, 10)));
    const done = finishStop(inside, id, at(h(8, 30)));
    expect(undoStep(done).progress).toMatchObject({ arrivedAt: h(8, 10), done: [] });
    expect(undoStep(inside).progress?.arrivedAt).toBeNull();
    expect(undoStep(undoStep(done))).toEqual(undoStep(done));
  });

  it('survives past midnight', () => {
    const trip = startTrip(make('botika'), at(h(8)));
    const tomorrow = at(h(1), { today: '2027-01-06' });
    const inside = arrive(trip, trip.progress!.nextId!, tomorrow);
    expect(
      tripSchema.safeParse(finishStop(inside, inside.progress!.nextId!, tomorrow)).success,
    ).toBe(true);
  });

  it('measures travel against the plan, without counting rush hour twice', () => {
    const base = make('dentista');
    const place = { name: 'Makati', at: areasIn(RULES)[4]!.at };
    const trip = startTrip({ ...base, stops: [{ ...base.stops[0]!, place }] }, at(h(8)));
    const id = base.stops[0]!.id;
    const planned = planOf(trip, at(h(8))).visits[0]!.arriveAt;
    const asPlanned = finishStop(arrive(trip, id, at(planned)), id, at(planned + 200));
    expect(measuredTravels(asPlanned)[0]?.ratio).toBeCloseTo(1, 1);
    const slow = finishStop(arrive(trip, id, at(planned + 60)), id, at(planned + 200));
    expect(measuredTravels(slow)[0]?.ratio).toBeGreaterThan(1.3);
  });

  it('does not count waiting for opening time as time spent there', () => {
    const base = make('Bukas, simbahan ng 9 AM');
    const placed = { ...base, date: TODAY, stops: [{ ...base.stops[0]!, place: CUBAO }] };
    const id = placed.stops[0]!.id;
    const trip = arrive(startTrip(placed, at(h(8))), id, at(h(8, 10)));
    expect(measuredStops(finishStop(trip, id, at(h(9, 50))))[0]?.minutes).toBe(50);
  });

  it('continues with the rest when the next stop is removed', () => {
    const trip = startTrip(make('botika, grocery'), at(h(8)));
    const stops = trip.stops.filter((stop) => stop.id !== trip.progress?.nextId);
    expect(planOf({ ...trip, stops }, at(h(8, 5))).visits).toHaveLength(1);
  });

  it('replans to another PSA after the first is closed', () => {
    let state = { trip: startTrip(passport(), at(h(8))), now: h(8) };
    while (kinds(state.trip, at(state.now))[0] !== 'psa') state = doNext(state.trip, state.now);
    const { trip, now } = state;
    const psa = trip.stops.find((stop) => stop.kind === 'psa')!;
    const others = branchesNear('psa', CUBAO.at, RULES).slice(1);
    const options = recover(toProblem(trip, at(now)), psa.id, others);
    expect(options.length).toBeGreaterThan(0);
    for (const option of options) {
      const changed = settle(applyRecovery(trip, psa.id, option), at(now));
      expect(solveTrip(changed, at(now))?.ok).toBe(true);
    }
  });

  it('moves a stop and what depends on it to a new trip', () => {
    const trip = passport();
    const psa = trip.stops.find((stop) => stop.kind === 'psa')!;
    const { today, later } = moveToNewTrip(trip, psa.id, at(h(7)), newId);
    expect(today.stops.map((stop) => stop.kind).sort()).toEqual(['atm', 'meal', 'parcel']);
    expect(later.stops.map((stop) => stop.kind).sort()).toEqual(['atm', 'dfa', 'psa']);
    expect(later.date).toBe('2027-01-06');
    expect(solveTrip(later, at(h(7)))?.ok).toBe(true);
  });
});

describe('after and around a trip', () => {
  it('repeats a finished trip with nothing done', () => {
    const again = repeatTrip(startTrip(passport(), at(h(8))), '2027-02-01', h(9), newId);
    expect(again).toMatchObject({ status: 'planned', progress: null, date: '2027-02-02' });
    expect(repeatTrip(passport(), '2027-02-01', h(1), newId).date).toBe('2027-02-01');
  });

  it('has a Plan B for the stop that others depend on', () => {
    const trip = passport();
    const planB = makePlanB(trip, planOf(trip), at(h(7)), []);
    expect(['atm', 'psa']).toContain(planB?.stop.kind);
    expect(planB?.recovery).not.toBeNull();
  });

  it('opens trips saved by the first version', () => {
    const trip = startTrip(make('botika'), at(h(8)));
    const { nextId: _next, before: _before, ...progress } = trip.progress!;
    const stops = trip.stops.map(({ isPriced: _isPriced, ...stop }) => stop);
    const old = {
      ...trip,
      stops,
      progress: { ...progress, done: [{ stopId: 'x', arrivedAt: 1, doneAt: 2 }] },
    };
    expect(tripSchema.safeParse(old).success).toBe(true);
  });
});

describe('offices', () => {
  const defaults = () => ({
    rules: RULES,
    language: 'fil' as const,
    start: null,
    used: [],
    held: [],
    newId: (() => {
      let next = 0;
      return () => `new-${(next += 1)}`;
    })(),
  });
  const context = { rules: RULES, held: [] };
  const kindsOf = (trip: Trip) => trip.stops.map((stop) => stop.kind);
  const dfaOf = (trip: Trip) => trip.stops.find((stop) => stop.kind === 'dfa')!;

  it('asks what a passport trip is for, and about the PSA appointment', () => {
    const trip = make('Passport');
    expect(kindsOf(trip)).toEqual(['dfa', 'psa', 'atm']);
    expect(officeQuestions(trip, context).map((stop) => stop.kind)).toEqual(['dfa', 'psa']);
  });

  it('drops the PSA and the ATM for a renewal, and brings them back for a new one', () => {
    const trip = make('Passport');
    const renewal = chooseService(trip, dfaOf(trip).id, 'dfa-renew', defaults());
    expect(kindsOf(renewal)).toEqual(['dfa']);
    expect(dfaOf(renewal).needs).toEqual(['passport']);
    const again = chooseService(renewal, dfaOf(trip).id, 'dfa-new', defaults());
    expect(kindsOf(again)).toEqual(['dfa', 'psa', 'atm']);
  });

  it('understands a renewal from the words', () => {
    const trip = make('Mag-renew ng passport ng 2 PM');
    expect(kindsOf(trip)).toEqual(['dfa']);
    expect(officeQuestions(trip, context)).toEqual([]);
  });

  it('keeps a stop the user asked for even when nothing needs it', () => {
    const trip = make('PSA tapos passport');
    const renewal = chooseService(trip, dfaOf(trip).id, 'dfa-renew', defaults());
    expect(kindsOf(renewal)).toContain('psa');
  });

  it('warns while there is no appointment', () => {
    const trip = make('NBI');
    expect(officeQuestions(trip, context)).toHaveLength(1);
    const unbooked = { ...trip, stops: trip.stops.map((s) => ({ ...s, isUnbooked: true })) };
    expect(officeQuestions(unbooked, context)).toEqual([]);
    expect(unbookedStops(unbooked, context)).toHaveLength(1);
  });

  it('opens trips saved before offices had services', () => {
    const { service: _service, isUnbooked: _isUnbooked, ...old } = make('NBI').stops[0]!;
    expect(tripStopSchema.parse(old)).toMatchObject({ service: null, isUnbooked: false });
  });
});
