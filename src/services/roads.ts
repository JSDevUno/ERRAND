import { z } from 'zod';

import {
  canUseExpressway,
  estimateLeg,
  type LatLng,
  type Leg,
  type LegLookup,
  type Ride,
} from '@/engine';

/**
 * Real road times from the public Valhalla server run by FOSSGIS. When it cannot
 * be reached, planning continues with estimates. It has no live traffic.
 */
const SERVER = 'https://valhalla1.openstreetmap.de/sources_to_targets';
const TIMEOUT_MS = 8000;

const responseSchema = z.object({
  sources_to_targets: z.array(
    z.array(z.object({ time: z.number().nullable(), distance: z.number().nullable() }).nullable()),
  ),
});

const cache = new Map<string, Leg>();
const round = (value: number): string => value.toFixed(4);
const keyOf = (from: LatLng, to: LatLng, ride: Ride): string =>
  [
    ride.type,
    canUseExpressway(ride),
    round(from.lat),
    round(from.lng),
    round(to.lat),
    round(to.lng),
  ].join('|');

export const roadLookup =
  (ride: Ride): LegLookup =>
  (from, to) =>
    cache.get(keyOf(from, to, ride)) ?? null;

/** Fetches times between all points. Returns false when the estimate must do. */
export async function loadRoads(
  points: readonly LatLng[],
  ride: Ride,
  fetcher: typeof fetch = fetch,
): Promise<boolean> {
  if (ride.type === 'commute' || points.length < 2) return false;
  if (hasRoads(points, ride)) return true;

  const locations = points.map(({ lat, lng }) => ({ lat, lon: lng }));
  const costing =
    ride.type === 'car' ? 'auto' : canUseExpressway(ride) ? 'motorcycle' : 'motor_scooter';
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const response = await fetcher(SERVER, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sources: locations,
        targets: locations,
        costing,
        units: 'kilometers',
      }),
      signal: abort.signal,
    });
    if (!response.ok) return false;
    const { sources_to_targets: table } = responseSchema.parse(await response.json());
    points.forEach((from, i) =>
      points.forEach((to, j) => {
        const cell = table[i]?.[j];
        if (i === j || cell?.time == null) return;
        // Costs and parking stay as estimated; only the driving time is replaced.
        const estimate = estimateLeg(from, to, ride);
        cache.set(keyOf(from, to, ride), { ...estimate, moving: Math.ceil(cell.time / 60) });
      }),
    );
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export const clearRoads = (): void => cache.clear();

/** True when every trip between these points uses a real road time. */
export const hasRoads = (points: readonly LatLng[], ride: Ride): boolean =>
  points.length > 1 &&
  points.every((a) => points.every((b) => a === b || cache.has(keyOf(a, b, ride))));
