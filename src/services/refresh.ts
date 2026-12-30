import { distanceKm, type LatLng } from '@/engine';
import type { Trip, TripStop } from '@/trip/model';
import { type FoundPlace, searchPlaces } from './placeSearch';

/** A result farther than this is a different place with a similar name. */
const SAME_PLACE_KM = 1.5;
/** Keeps within the free server's fair use. */
const MAX_LOOKUPS = 5;

const canRefresh = (stop: TripStop): boolean =>
  stop.place !== null && !stop.isNearby && stop.hoursFrom === 'usual';

/**
 * Looks up each chosen place online and fills in its real position, hours, and
 * phone. Hours the user typed are never replaced. Returns null when nothing changed.
 */
export async function refreshStops(
  trip: Trip,
  search: (query: string, near: LatLng) => Promise<FoundPlace[]> = searchPlaces,
): Promise<TripStop[] | null> {
  let hasChanged = false;
  const stops = [...trip.stops];
  for (const stop of trip.stops.filter(canRefresh).slice(0, MAX_LOOKUPS)) {
    const place = stop.place;
    if (!place) continue;
    // The closest one, because branches of one shop can be a street apart.
    const [found] = (await search(place.name, place.at)).sort(
      (a, b) => distanceKm(a.at, place.at) - distanceKm(b.at, place.at),
    );
    if (!found || distanceKm(found.at, place.at) > SAME_PLACE_KM) continue;
    hasChanged = true;
    stops[trip.stops.indexOf(stop)] = {
      ...stop,
      place: { name: place.name, at: found.at },
      phone: stop.phone ?? found.phone,
      ...(found.hours ? { hours: found.hours, hoursFrom: 'map' as const } : {}),
    };
  }
  return hasChanged ? stops : null;
}
