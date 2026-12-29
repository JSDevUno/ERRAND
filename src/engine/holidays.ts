import type { BaseRules } from '@/rules/schema';
import { addDays, weekday } from './time';
import type { IsoDate } from './types';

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

export function holidayName(date: IsoDate, { holidays }: BaseRules): string | null {
  const found = holidays.list.find((holiday) => {
    if ('date' in holiday) return holiday.date === date;
    if ('yearly' in holiday) return holiday.yearly === date.slice(5);
    if ('easter' in holiday) {
      return addDays(easter(Number(date.slice(0, 4))), holiday.easter) === date;
    }
    const { month, weekday: day } = holiday.lastWeekday;
    const isInMonth = Number(date.slice(5, 7)) === month;
    const isLast = Number(addDays(date, 7).slice(5, 7)) !== month;
    return isInMonth && isLast && weekday(date) === day;
  });
  return found?.name ?? null;
}
