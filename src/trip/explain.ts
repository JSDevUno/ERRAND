import { formatMinute, type Plan } from '@/engine';
import type { Text } from '@/i18n';
import type { Trip } from './model';

/** Plain reasons for the order, taken from the plan itself. */
export function explainPlan(
  trip: Trip,
  plan: Plan,
  held: readonly string[],
  text: Text,
  nameOf: (item: string) => string,
): string {
  const stops = plan.visits.flatMap((v) => trip.stops.find((stop) => stop.id === v.stopId) ?? []);
  const reasons: string[] = [];

  stops.forEach((stop, index) => {
    const later = stops.slice(index + 1);
    for (const item of stop.gives) {
      const user = held.includes(item) ? undefined : later.find((s) => s.needs.includes(item));
      if (user) reasons.push(text.why.before(stop.name, nameOf(item), user.name));
    }
  });
  const fixed = stops.find((stop) => stop.appointment !== null);
  if (fixed) {
    reasons.push(text.why.appointment(fixed.name, formatMinute(fixed.appointment ?? 0, true)));
  }
  for (const id of plan.skipped) {
    const stop = trip.stops.find((other) => other.id === id);
    if (stop) reasons.push(text.why.skipped(stop.name));
  }
  return reasons.length > 0 ? reasons.slice(0, 3).join(' ') : text.why.fastest;
}
