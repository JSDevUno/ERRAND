import { addDays, weekday } from './time';
import type { IsoDate } from './types';

/**
 * Official lists: Proclamation No. 1006 (2026) and No. 1427 (2027).
 * Eid'l Fitr and Eid'l Adha are declared separately and are not included.
 */
const DECLARED: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  '2026': {
    '02-17': 'Chinese New Year',
    '04-04': 'Black Saturday',
    '11-02': "All Souls' Day",
    '12-24': 'Christmas Eve',
  },
  '2027': {
    '02-06': 'Chinese New Year',
    '03-27': 'Black Saturday',
    '11-02': "All Souls' Day",
    '12-24': 'Christmas Eve',
  },
};

const YEARLY: Readonly<Record<string, string>> = {
  '01-01': "New Year's Day",
  '04-09': 'Araw ng Kagitingan',
  '05-01': 'Labor Day',
  '06-12': 'Independence Day',
  '08-21': 'Ninoy Aquino Day',
  '11-01': "All Saints' Day",
  '11-30': 'Bonifacio Day',
  '12-08': 'Immaculate Conception',
  '12-25': 'Christmas Day',
  '12-30': 'Rizal Day',
  '12-31': 'Last Day of the Year',
};

/** Gregorian Easter (Anonymous algorithm). */
function easter(year: number): IsoDate {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function holidayName(date: IsoDate): string | null {
  const year = date.slice(0, 4);
  const monthDay = date.slice(5);
  const fixed = YEARLY[monthDay] ?? DECLARED[year]?.[monthDay];
  if (fixed) return fixed;

  const sunday = easter(Number(year));
  if (date === addDays(sunday, -3)) return 'Maundy Thursday';
  if (date === addDays(sunday, -2)) return 'Good Friday';

  const isLastMondayOfAugust =
    monthDay.startsWith('08') && weekday(date) === 1 && addDays(date, 7).slice(5, 7) === '09';
  return isLastMondayOfAugust ? 'National Heroes Day' : null;
}
