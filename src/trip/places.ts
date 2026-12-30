import { distanceKm, type LatLng } from '@/engine';
import type { BaseRules } from '@/rules/schema';
import type { Place, Trip, TripStop } from './model';

export interface Branch extends Place {
  kind: string;
  /** Known only for some branches. Others use the usual hours. */
  hours?: TripStop['hours'];
}

const toPlace = ({ name, lat, lng }: { name: string; lat: number; lng: number }): Place => ({
  name,
  at: { lat, lng },
});

export const areasIn = (rules: BaseRules): Place[] => rules.areas.map(toPlace);

/** Branches of one kind, nearest first: from the rules and from past trips. */
export function branchesNear(
  kind: string,
  from: LatLng,
  rules: BaseRules,
  used: readonly Branch[] = [],
): Branch[] {
  const listed = rules.branches
    .filter((branch) => branch.kind === kind)
    .map((branch): Branch => ({
      kind,
      ...toPlace(branch),
      ...(branch.hours ? { hours: branch.hours } : {}),
    }));
  const names = new Set(listed.map((branch) => branch.name));
  const own = used.filter((branch) => branch.kind === kind && !names.has(branch.name));
  return [...listed, ...own].sort((a, b) => distanceKm(from, a.at) - distanceKm(from, b.at));
}

/** Every place the user picked before, newest first and without repeats. */
export function usedPlaces(trips: readonly Trip[]): Branch[] {
  const found = new Map<string, Branch>();
  const newest = [...trips].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  for (const trip of newest) {
    for (const stop of trip.stops) {
      const key = `${stop.kind}|${stop.place?.name}`;
      if (stop.place && !found.has(key)) found.set(key, { kind: stop.kind, ...stop.place });
    }
  }
  return [...found.values()];
}

/** Where to look for a stop: around the last other place in the trip, or the start. */
export function lookAround(trip: Trip, stopId: string, home: Place | null): Place | null {
  const placed = trip.stops.filter((stop) => stop.id !== stopId && stop.place && !stop.isNearby);
  return placed.at(-1)?.place ?? trip.start ?? home;
}
