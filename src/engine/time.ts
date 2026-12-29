import type { IsoDate, Minute } from './types';

export const DAY_MINUTES = 24 * 60;

function parts(date: IsoDate): [number, number, number] {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new Error(`Invalid date: ${date}`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/** 0 is Sunday. Uses UTC so the phone's time zone cannot shift the day. */
export function weekday(date: IsoDate): number {
  const [year, month, day] = parts(date);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function addDays(date: IsoDate, days: number): IsoDate {
  const [year, month, day] = parts(date);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** Local calendar day of a clock reading. */
export function toIsoDate(now: Date): IsoDate {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

export function toMinute(now: Date): Minute {
  return now.getHours() * 60 + now.getMinutes();
}

/** 8:50 or, with the period, 8:50 AM. */
export function formatMinute(minute: Minute, withPeriod = false): string {
  const rounded = ((Math.round(minute) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  const hour = Math.floor(rounded / 60);
  const text = `${hour % 12 === 0 ? 12 : hour % 12}:${String(rounded % 60).padStart(2, '0')}`;
  return withPeriod ? `${text} ${hour < 12 ? 'AM' : 'PM'}` : text;
}
