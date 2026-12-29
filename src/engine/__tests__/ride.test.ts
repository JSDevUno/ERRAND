import { holidayName } from '../holidays';
import { canUseExpressway, createClock, isCodingDay, legBetween } from '../ride';
import { addDays, formatMinute, weekday } from '../time';
import { CUBAO, hm, RULES } from './fixtures';

const BAGUIO = { lat: 16.412, lng: 120.593 };

describe('vehicle rules', () => {
  it('allows motorcycles on expressways only from 400 cc', () => {
    expect(canUseExpressway({ type: 'motor', cc: 399 }, RULES)).toBe(false);
    expect(canUseExpressway({ type: 'motor', cc: 400 }, RULES)).toBe(true);
    const small = legBetween(CUBAO, BAGUIO, { type: 'motor', cc: 155 }, RULES);
    const big = legBetween(CUBAO, BAGUIO, { type: 'motor', cc: 650 }, RULES);
    expect(small.moving).toBeGreaterThan(big.moving);
    expect(small.cost).toBeLessThan(big.cost);
  });

  it.each([
    [1, '2027-01-04'],
    [2, '2027-01-04'],
    [4, '2027-01-05'],
    [6, '2027-01-06'],
    [8, '2027-01-07'],
    [0, '2027-01-08'],
  ])('codes plates ending in %i on %s only', (plateEnd, date) => {
    const week = Array.from({ length: 7 }, (_, i) => addDays('2027-01-03', i));
    const coded = week.filter((day) => isCodingDay({ type: 'car', plateEnd }, day, RULES));
    expect(coded).toEqual([date]);
  });

  it('lifts coding on holidays and for motorcycles', () => {
    expect(isCodingDay({ type: 'car', plateEnd: 5 }, '2026-12-30', RULES)).toBe(false);
    expect(isCodingDay({ type: 'motor', cc: 155 }, '2027-01-04', RULES)).toBe(false);
  });

  it('makes a coded car wait until 10 AM', () => {
    const clock = createClock({ type: 'car', plateEnd: 1 }, '2027-01-04', RULES);
    const leg = { moving: 30, fixed: 10, cost: 0 };
    expect(clock.travel(hm(8), leg)?.leaveAt).toBe(hm(10));
    expect(clock.travel(hm(6, 45), leg)?.leaveAt).toBe(hm(10));
  });

  it('never arrives earlier by leaving later', () => {
    const rides = [{ type: 'commute' }, { type: 'car', plateEnd: 1 }] as const;
    for (const ride of rides) {
      const clock = createClock(ride, '2027-01-04', RULES);
      for (const moving of [10, 45, 120]) {
        let previous = 0;
        for (let time = 0; time < hm(20); time += 1) {
          const arriveAt = clock.travel(time, { moving, fixed: 5, cost: 0 })?.arriveAt ?? 0;
          expect(arriveAt).toBeGreaterThanOrEqual(previous);
          previous = arriveAt;
        }
      }
    }
  });
});

describe('calendar', () => {
  it.each([
    ['2026-12-30', 'Rizal Day'],
    ['2026-12-31', 'Last Day of the Year'],
    ['2027-01-01', "New Year's Day"],
    ['2027-03-25', 'Maundy Thursday'],
    ['2027-03-26', 'Good Friday'],
    ['2027-03-27', 'Black Saturday'],
    ['2027-08-30', 'National Heroes Day'],
    ['2026-08-31', 'National Heroes Day'],
  ])('knows %s is %s', (date, name) => {
    expect(holidayName(date, RULES)).toBe(name);
  });

  it('leaves ordinary days alone', () => {
    expect(holidayName('2027-01-05', RULES)).toBeNull();
    expect(holidayName('2027-08-23', RULES)).toBeNull();
  });

  it('counts days and formats time', () => {
    expect(weekday('2026-12-29')).toBe(2);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(formatMinute(0, true)).toBe('12:00 AM');
    expect(formatMinute(hm(13, 5), true)).toBe('1:05 PM');
  });
});
