import { holidayName } from './holidays';
import { weekday } from './time';
import type { IsoDate, LatLng, Minute, OpenHours, Ride } from './types';

/**
 * Travel estimates. These are planning guesses, not measured data, and every
 * screen labels them "tantiya". Change them here only.
 */
export const ESTIMATES = {
  detour: 1.35,
  walkKmh: 4.5,
  walkMaxKm: 0.8,
  nearbyMinutes: 10,
  longTripKm: 30,
  commute: { cityKmh: 16, longKmh: 45, waitMinutes: 10, baseFare: 15, baseKm: 4, perKm: 2.2 },
  motor: { cityKmh: 24, longKmh: 40, perKm: 2.5, parkMinutes: 5, parkFee: 20 },
  car: { cityKmh: 18, longKmh: 60, perKm: 7, tollPerKm: 3.5, parkMinutes: 10, parkFee: 50 },
  /** Weekday traffic: [from, until, multiplier]. */
  rush: [
    [6 * 60 + 30, 9 * 60 + 30, 1.35],
    [16 * 60 + 30, 20 * 60, 1.45],
  ] as const,
  lastRideHome: 21 * 60 + 30,
} as const;

export const EXPRESSWAY_MIN_CC = 400;

export function canUseExpressway(ride: Ride): boolean {
  if (ride.type === 'commute') return true;
  return ride.type === 'car' || ride.cc >= EXPRESSWAY_MIN_CC;
}

/** MMDA number coding applies to cars on ordinary weekdays. */
export function isCodingDay(ride: Ride, date: IsoDate): boolean {
  if (ride.type !== 'car' || ride.plateEnd === null || holidayName(date)) return false;
  const day = weekday(date);
  const codingDay = ride.plateEnd === 0 ? 5 : Math.ceil(ride.plateEnd / 2);
  return day === codingDay;
}

const CODING_WINDOWS: readonly OpenHours[] = [
  { open: 7 * 60, close: 10 * 60 },
  { open: 17 * 60, close: 20 * 60 },
];

export function bannedWindows(ride: Ride, date: IsoDate): readonly OpenHours[] {
  return isCodingDay(ride, date) ? CODING_WINDOWS : [];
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

export const NO_LEG: Leg = { moving: 0, fixed: 0, cost: 0 };
export const NEARBY_LEG: Leg = { moving: 0, fixed: ESTIMATES.nearbyMinutes, cost: 0 };

/** Estimated trip between two known points. */
export function estimateLeg(from: LatLng, to: LatLng, ride: Ride): Leg {
  const km = distanceKm(from, to) * ESTIMATES.detour;
  if (km < 0.05) return NO_LEG;
  if (km <= ESTIMATES.walkMaxKm) {
    return { moving: 0, fixed: Math.ceil((km / ESTIMATES.walkKmh) * 60), cost: 0 };
  }

  const isLong = km > ESTIMATES.longTripKm;
  if (ride.type === 'commute') {
    const e = ESTIMATES.commute;
    return {
      moving: Math.ceil((km / (isLong ? e.longKmh : e.cityKmh)) * 60),
      fixed: e.waitMinutes,
      cost: Math.ceil(e.baseFare + Math.max(0, km - e.baseKm) * e.perKm),
    };
  }

  const e = ride.type === 'motor' ? ESTIMATES.motor : ESTIMATES.car;
  const usesExpressway = isLong && canUseExpressway(ride);
  const longKmh = usesExpressway ? ESTIMATES.car.longKmh : ESTIMATES.motor.longKmh;
  const toll = usesExpressway ? km * ESTIMATES.car.tollPerKm : 0;
  return {
    moving: Math.ceil((km / (isLong ? longKmh : e.cityKmh)) * 60),
    fixed: e.parkMinutes,
    cost: Math.ceil(km * e.perKm + toll + e.parkFee),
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
export function createClock(ride: Ride, date: IsoDate): Clock {
  const isWorkday = weekday(date) >= 1 && weekday(date) <= 5 && !holidayName(date);
  const rush = isWorkday ? ESTIMATES.rush : [];
  const banned = bannedWindows(ride, date);
  const breaks = [
    ...rush.flatMap(([from, until]) => [from, until]),
    ...banned.flatMap((window) => [window.open, window.close]),
  ].sort((a, b) => a - b);

  const arrival = (leaveAt: Minute, leg: Leg): Minute | null => {
    const slow = rush.find(([from, until]) => leaveAt >= from && leaveAt < until)?.[2] ?? 1;
    const arriveAt = leaveAt + Math.ceil(leg.moving * slow) + leg.fixed;
    const isBanned = banned.some((w) => leaveAt < w.close && arriveAt > w.open);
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
