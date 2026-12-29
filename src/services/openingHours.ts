import type { OpenHours } from '@/engine';

const DAYS = ['su', 'mo', 'tu', 'we', 'th', 'fr', 'sa'];
const RULE =
  /^(?:([a-z]{2}(?:-[a-z]{2})?(?:,[a-z]{2}(?:-[a-z]{2})?)*) )?(off|closed|\d{1,2}:\d{2}-\d{1,2}:\d{2}(?:,\d{1,2}:\d{2}-\d{1,2}:\d{2})*)$/;

function daysIn(text: string): number[] | null {
  const days: number[] = [];
  for (const part of text.split(',')) {
    const [from, to = from] = part.split('-');
    const first = DAYS.indexOf(from ?? '');
    const last = DAYS.indexOf(to ?? '');
    if (first < 0 || last < 0) return null;
    for (let day = first; ; day = (day + 1) % 7) {
      days.push(day);
      if (day === last) break;
    }
  }
  return days;
}

function toMinute(text: string): number {
  const [hour, minute] = text.split(':').map(Number) as [number, number];
  return hour * 60 + minute;
}

/**
 * Reads the common forms of OpenStreetMap opening hours, such as
 * "Mo-Fr 08:00-17:00; Sa 09:00-12:00". Returns null for anything it is not sure
 * about, because a wrong guess is worse than none.
 */
export function parseOpeningHours(value: string): (OpenHours | null)[] | null {
  const text = value
    .trim()
    .toLowerCase()
    .replace(/\s*([,-])\s*/g, '$1');
  if (text === '24/7') return Array.from({ length: 7 }, () => ({ open: 0, close: 1440 }));

  const week: (OpenHours | null)[] = Array(7).fill(null);
  for (const rule of text.split(';').map((part) => part.trim())) {
    if (!rule || /^ph (off|closed)$/.test(rule)) continue;
    const match = RULE.exec(rule.replace(/,ph(?= )/, ''));
    const days = match && (match[1] ? daysIn(match[1]) : [0, 1, 2, 3, 4, 5, 6]);
    if (!match || !days) return null;

    let hours: OpenHours | null = null;
    if (/\d/.test(match[2] ?? '')) {
      const ranges = (match[2] as string).split(',').map((range) => range.split('-').map(toMinute));
      const open = ranges[0]?.[0] ?? 0;
      let close = ranges.at(-1)?.[1] ?? 0;
      // A lunch break cannot be stored, so split hours are not trusted.
      if (ranges.length > 1 || open > 1440) return null;
      if (close <= open) close = 1440;
      hours = { open, close: Math.min(close, 1440) };
    }
    for (const day of days) week[day] = hours;
  }
  return week.some(Boolean) ? week : null;
}
