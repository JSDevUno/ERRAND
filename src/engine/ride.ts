import type { BaseRules, Rules } from '@/rules/schema';
import { holidayName } from './holidays';
import { weekday } from './time';
import type { IsoDate, LatLng, Minute, Ride } from './types';

export function canUseExpressway(ride: Ride, { vehicle }: BaseRules): boolean {
  return ride.type !== 'motor' || ride.cc >= vehicle.expresswayMinCc;
}

/** Weekday when a plate digit is coded, or null when it never is. */
export function codingWeekday(plateEnd: number, { vehicle }: BaseRules): number | null {
  const found = Object.entries(vehicle.coding.digits).find(([, digits]) =>
    digits.includes(plateEnd),
  );
  return found ? Number(found[0]) : null;
}

/** Number coding applies to cars, and not on holidays. */
export function isCodingDay(ride: Ride, date: IsoDate, rules: BaseRules): boolean {
  if (ride.type !== 'car' || ride.plateEnd === null || holidayName(date, rules)) return false;
  return codingWeekday(ride.plateEnd, rules) === weekday(date);
}

export function distanceKm(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface Leg {
  /** Minutes that traffic stretches. */
  moving: number;
  /** Minutes that traffic does not change: waiting, walking, parking. */
  fixed: number;
  cost: number;
}

export const nearbyLeg = ({ travel }: Rules): Leg => ({
  moving: 0,
  fixed: travel.nearbyMinutes,
  cost: 0,
});

/** Closer than this is the same place. */
const SAME_PLACE_KM = 0.05;

/**
 * Trip between two known points. `roadMinutes` replaces the guessed driving time
 * when a real one is known. Both are adjusted by the user's own past trips.
 */
export function legBetween(
  from: LatLng,
  to: LatLng,
  ride: Ride,
  rules: Rules,
  roadMinutes: Minute | null = null,
): Leg {
  const { travel, pace } = rules;
  const km = distanceKm(from, to) * travel.detour;
  if (km < SAME_PLACE_KM) return { moving: 0, fixed: 0, cost: 0 };
  if (km <= travel.walkMaxKm) {
    return { moving: 0, fixed: Math.ceil((km / travel.walkKmh) * 60), cost: 0 };
  }

  const isLong = km > travel.longTripKm;
  const minutesAt = (kmh: number): Minute => {
    const source = roadMinutes === null ? 'estimate' : 'road';
    return Math.ceil((roadMinutes ?? (km / kmh) * 60) * pace[source][ride.type]);
  };
  if (ride.type === 'commute') {
    const e = travel.commute;
    return {
      moving: minutesAt(isLong ? e.longKmh : e.cityKmh),
      fixed: e.waitMinutes,
      cost: Math.ceil(e.baseFare + Math.max(0, km - e.baseKm) * e.perKm),
    };
  }

  const e = travel[ride.type];
  const usesExpressway = isLong && canUseExpressway(ride, rules);
  return {
    moving: minutesAt(usesExpressway ? e.expresswayKmh : isLong ? e.longKmh : e.cityKmh),
    fixed: e.parkMinutes,
    cost: Math.ceil(km * (e.perKm + (usesExpressway ? e.tollPerKm : 0)) + e.parkFee),
  };
}

export interface Clock {
  /** Earliest arrival, waiting before leaving when that is faster or required. */
  travel(leaveAt: Minute, leg: Leg): { leaveAt: Minute; arriveAt: Minute } | null;
}

/**
 * Applies rush hour and coding. Leaving earlier never arrives later, which is
 * what lets the planner keep only the earliest arrival at each state.
 */
export function createClock(ride: Ride, date: IsoDate, rules: Rules): Clock {
  const isWorkday = weekday(date) >= 1 && weekday(date) <= 5 && !holidayName(date, rules);
  const rush = isWorkday ? rules.travel.rush : [];
  const banned = isCodingDay(ride, date, rules) ? rules.vehicle.coding.windows : [];
  const breaks = [...rush, ...banned]
    .flatMap(({ from, until }) => [from, until])
    .sort((a, b) => a - b);

  const arrival = (leaveAt: Minute, leg: Leg): Minute | null => {
    const slower = rush.find((r) => leaveAt >= r.from && leaveAt < r.until)?.slower ?? 1;
    const arriveAt = leaveAt + Math.ceil(leg.moving * slower) + leg.fixed;
    const isBanned = banned.some((w) => leaveAt < w.until && arriveAt > w.from);
    return isBanned && leg.moving > 0 ? null : arriveAt;
  };

  return {
    travel(leaveAt, leg) {
      let best: { leaveAt: Minute; arriveAt: Minute } | null = null;
      for (const candidate of [leaveAt, ...breaks.filter((time) => time > leaveAt)]) {
        const arriveAt = arrival(candidate, leg);
        if (arriveAt !== null && (best === null || arriveAt < best.arriveAt)) {
          best = { leaveAt: candidate, arriveAt };
        }
      }
      return best;
    },
  };
}
