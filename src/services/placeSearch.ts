import { z } from 'zod';

import type { LatLng, OpenHours } from '@/engine';
import type { Place } from '@/trip/model';
import { getJson } from './http';
import { parseOpeningHours } from './openingHours';

/**
 * OpenStreetMap search. Its rules: one request per second, only when the user
 * asks, and say which app is calling. Never call this while typing.
 */
const SERVER = 'https://nominatim.openstreetmap.org';
const MIN_GAP_MS = 1100;
/** Half the width of the area searched first, in degrees. About 55 km. */
const NEAR_DEGREES = 0.5;
/** About 11 km. */
const INSIDE_DEGREES = 0.1;
const MAX_CLOSE = 5;
const MAX_RESULTS = 8;

let lastCall = 0;

const resultsSchema = z.array(
  z.object({
    display_name: z.string(),
    osm_type: z.string().optional(),
    osm_id: z.number().optional(),
    lat: z.coerce.number(),
    lon: z.coerce.number(),
    extratags: z.record(z.string(), z.string()).nullish(),
  }),
);

export interface FoundPlace extends Place {
  /** Its id on OpenStreetMap, such as N10299602627. Empty when not given. */
  mapId: string;
  hours: (OpenHours | null)[] | null;
  phone: string | null;
}

/**
 * Places near `near` come first, because a name such as "Luneta" exists in many
 * provinces. The rest of the country follows, for trips out of town.
 */
export async function searchPlaces(
  query: string,
  near: LatLng | null = null,
  fetcher: typeof fetch = fetch,
): Promise<FoundPlace[]> {
  const text = query.trim().slice(0, 100);
  if (text.length < 3) return [];
  const close = near ? await request(text, near, fetcher) : [];
  const anywhere = await request(text, null, fetcher);
  const isListed = (place: FoundPlace): boolean =>
    close.some((other) => other.at.lat === place.at.lat && other.at.lng === place.at.lng);
  return [...close.slice(0, MAX_CLOSE), ...anywhere.filter((place) => !isListed(place))].slice(
    0,
    MAX_RESULTS,
  );
}

const request = (text: string, near: LatLng | null, fetcher: typeof fetch) =>
  ask(
    `${SERVER}/search?format=jsonv2&limit=6&extratags=1&countrycodes=ph&q=${encodeURIComponent(text)}${near ? areaAround(near) : ''}`,
    fetcher,
  );

async function ask(url: string, fetcher: typeof fetch): Promise<FoundPlace[]> {
  const wait = lastCall + MIN_GAP_MS - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastCall = Date.now();

  return resultsSchema.parse(await getJson(url, fetcher)).map((item) => ({
    name: item.display_name.split(', ').slice(0, 3).join(', ').slice(0, 120),
    at: { lat: item.lat, lng: item.lon },
    mapId: `${item.osm_type?.charAt(0).toUpperCase() ?? ''}${item.osm_id ?? ''}`,
    hours: parseOpeningHours(item.extratags?.opening_hours ?? ''),
    phone: cleanPhone(item.extratags?.phone ?? item.extratags?.['contact:phone']),
  }));
}

/** Everything called this inside a small area. The name of a category works too. */
export const searchInside = (words: string, around: LatLng, fetcher: typeof fetch) =>
  ask(
    `${SERVER}/search?format=jsonv2&limit=40&extratags=1&countrycodes=ph&q=${encodeURIComponent(words)}${areaAround(around, INSIDE_DEGREES)}`,
    fetcher,
  );

/** Hours and phone of one place on the map. Both null when the map has none. */
export async function detailsOf(
  mapId: string,
  fetcher: typeof fetch = fetch,
): Promise<Pick<FoundPlace, 'hours' | 'phone'>> {
  const [found] = await ask(`${SERVER}/lookup?format=jsonv2&extratags=1&osm_ids=${mapId}`, fetcher);
  return { hours: found?.hours ?? null, phone: found?.phone ?? null };
}

const areaAround = ({ lat, lng }: LatLng, degrees = NEAR_DEGREES): string =>
  `&bounded=1&viewbox=${[lng - degrees, lat - degrees, lng + degrees, lat + degrees].map((n) => n.toFixed(4)).join(',')}`;

/** Keeps only characters that can be dialled. */
function cleanPhone(value: string | undefined): string | null {
  const phone = value?.split(/[;,/]/)[0]?.replace(/[^\d+]/g, '') ?? '';
  return phone.length >= 7 && phone.length <= 16 ? phone : null;
}
