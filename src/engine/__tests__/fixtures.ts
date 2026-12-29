import { bundledRules, combineRules, NO_VALUES } from '@/rules/rules';
import { DAY_MINUTES } from '../time';
import type { Problem, Stop, WeeklyHours } from '../types';

export const RULES = combineRules(bundledRules, NO_VALUES);

export const hm = (hour: number, minute = 0): number => hour * 60 + minute;
export const everyDay = (open: number, close: number): WeeklyHours =>
  Array.from({ length: 7 }, () => ({ open, close }));
export const weekdays = (open: number, close: number): WeeklyHours =>
  Array.from({ length: 7 }, (_, day) => (day === 0 || day === 6 ? null : { open, close }));

export const CUBAO = { lat: 14.6195, lng: 121.0511 };
export const PSA = { lat: 14.642, lng: 121.048 };
export const DFA = { lat: 14.5286, lng: 120.9907 };

export const stop = (id: string, change: Partial<Stop> = {}): Stop => ({
  id,
  name: id,
  at: CUBAO,
  hours: everyDay(0, DAY_MINUTES),
  closedOnHolidays: false,
  duration: 30,
  cost: 0,
  must: true,
  appointment: null,
  notBefore: null,
  needs: [],
  gives: [],
  ...change,
});

export const problem = (stops: Stop[], change: Partial<Problem> = {}): Problem => ({
  rules: RULES,
  date: '2027-01-05',
  start: CUBAO,
  end: CUBAO,
  departAt: hm(8),
  returnBy: hm(18),
  lastRideHome: hm(21, 30),
  budget: 2000,
  ride: { type: 'commute' },
  stops,
  held: ['valid-id'],
  ...change,
});

/** The passport trip used in the design. */
export const passportTrip = (change: Partial<Problem> = {}): Problem =>
  problem(
    [
      stop('dfa', {
        at: DFA,
        hours: weekdays(hm(8), hm(17)),
        closedOnHolidays: true,
        duration: 90,
        cost: 950,
        appointment: hm(14),
        needs: ['birth-cert', 'valid-id'],
        gives: ['passport'],
      }),
      stop('parcel', { at: null, hours: everyDay(hm(10), hm(20)), duration: 15 }),
      stop('psa', {
        at: PSA,
        hours: weekdays(hm(8), hm(17)),
        closedOnHolidays: true,
        duration: 90,
        cost: 155,
        needs: ['cash'],
        gives: ['birth-cert'],
      }),
      stop('meal', { at: null, hours: everyDay(hm(6), hm(22)), duration: 60, cost: 180 }),
      stop('atm', { at: null, duration: 10, gives: ['cash'] }),
    ],
    change,
  );
