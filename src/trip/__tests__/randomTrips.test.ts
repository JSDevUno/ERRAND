import fc from 'fast-check';

import { recover } from '@/engine';
import { readSentence } from '@testing/readSentence';
import { bundledRules, combineRules, NO_VALUES } from '@/rules/rules';
import { type Trip, tripSchema } from '../model';
import { areasIn, branchesNear } from '../places';
import {
  applyRecovery,
  arrive,
  type Context,
  createTrip,
  finishStop,
  moveToNewTrip,
  needsPlace,
  settle,
  solveTrip,
  startTrip,
  toProblem,
  undoStep,
} from '../trip';

const RULES = combineRules(bundledRules, NO_VALUES);
const AREAS = areasIn(RULES);
const SENTENCES = [
  'DFA ng 2 PM, tapos parcel, tapos kain, kung kaya grocery',
  'Botika, bangko, simbahan ng 5 PM',
  'Bayad bills, palengke, gupit, kung kaya kape',
  'NBI, barangay, SSS, uwi bago 4 PM',
  'Gym ng 6 AM, almusal, trabaho ng 9 AM',
];
const ACTIONS = ['arrive', 'finish', 'undo', 'wait', 'closed', 'full', 'ride', 'remove'] as const;

/** Whatever a user does, in any order, the trip stays valid and can be ended. */
it('survives any order of taps', () => {
  let id = 0;
  fc.assert(
    fc.property(
      fc.constantFrom(...SENTENCES),
      fc.integer({ min: 0, max: 1439 }),
      fc.array(fc.tuple(fc.constantFrom(...ACTIONS), fc.integer({ min: 0, max: 200 })), {
        maxLength: 25,
      }),
      (sentence, startAt, actions) => {
        let now = startAt;
        const newId = (): string => `r${(id += 1)}`;
        const context = (): Context => ({
          rules: RULES,
          held: ['valid-id'],
          lastRideHome: RULES.planning.lastRideHome,
          today: '2027-01-05',
          now,
        });
        const made = createTrip(readSentence(sentence, RULES), {
          rules: RULES,
          language: 'fil',
          today: '2027-01-05',
          now,
          start: AREAS[0]!,
          ride: { type: 'commute' },
          held: ['valid-id'],
          used: [],
          newId,
        });
        const stops = made.stops.map((s) => (needsPlace(s) ? { ...s, place: AREAS[3]! } : s));
        let trip: Trip = startTrip({ ...made, stops }, context());

        for (const [action, amount] of actions) {
          const result = solveTrip(trip, context());
          const next = result?.ok ? result.plan.visits[0]?.stopId : trip.progress?.nextId;
          const stop = trip.stops.find((other) => other.id === next);
          if (action === 'wait') now = Math.min(1439, now + amount);
          if (action === 'undo') trip = undoStep(trip);
          if (action === 'ride') trip = { ...trip, ride: { type: 'car', plateEnd: amount % 10 } };
          if (!stop) continue;
          if (action === 'arrive') trip = arrive(trip, stop.id, context());
          if (action === 'finish') trip = finishStop(trip, stop.id, context());
          if (action === 'remove') {
            trip = { ...trip, stops: trip.stops.filter((other) => other.id !== stop.id) };
          }
          if (action === 'full') {
            const { today, later } = moveToNewTrip(trip, stop.id, context(), newId);
            trip = settle(today, context());
            expect(tripSchema.safeParse(later).success).toBe(true);
          }
          if (action === 'closed') {
            const others = branchesNear(stop.kind, AREAS[0]!.at, RULES);
            const [option] = recover(toProblem(trip, context()), stop.id, others);
            if (option) trip = settle(applyRecovery(trip, stop.id, option), context());
          }
          const check = tripSchema.safeParse(trip);
          if (!check.success) throw new Error(`${action}: ${check.error.message}`);
        }

        // Nothing can trap the user: every stop can be finished, then home.
        for (let i = 0; i < 25; i += 1) {
          const result = solveTrip(trip, context());
          const doneIds = new Set(trip.progress?.done.map((item) => item.stopId));
          const left = trip.stops.filter((other) => !doneIds.has(other.id));
          const heading = left.find((other) => other.id === trip.progress?.nextId) ?? left[0];
          const next = result?.ok ? result.plan.visits[0]?.stopId : heading?.id;
          if (!next) break;
          trip = finishStop(arrive(trip, next, context()), next, context());
        }
        const end = solveTrip(trip, context());
        expect(end?.ok && end.plan.visits).toEqual([]);
      },
    ),
    { numRuns: 1500, seed: 7 },
  );
}, 120_000);
