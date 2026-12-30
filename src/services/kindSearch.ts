import { z } from 'zod';

import { distanceKm, type LatLng } from '@/engine';
import { normalise } from '@/language/reader';
import type { Kind } from '@/rules/schema';
import type { Place } from '@/trip/model';
import { getJson } from './http';
import { searchInside, searchPlaces } from './placeSearch';

/**
 * Real places of one kind, such as cafés, from OpenStreetMap through Photon.
 * Free, with no key. It can search inside a category, which Nominatim cannot.
 */
const SERVER = 'https://photon.komoot.io';
const PHILIPPINES = '116,4,127,21.5';
const RADIUS_KM = 10;
const MAX_NEAR = 50;
const MAX_FOUND = 20;
const MAX_AREAS = 5;
/** The second server allows one request a second, so only the main ones are asked. */
const MAX_CATEGORIES = 2;
/** Kinds of areas, not shops or streets. */
const AREA_LAYERS = ['city', 'district', 'locality', 'county', 'state'];

const resultsSchema = z.object({
  features: z.array(
    z.object({
      geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]) }),
      properties: z.object({
        osm_type: z.string(),
        osm_id: z.number(),
        name: z.string().optional(),
        street: z.string().optional(),
        district: z.string().optional(),
        city: z.string().optional(),
        county: z.string().optional(),
        state: z.string().optional(),
        countrycode: z.string().optional(),
      }),
    }),
  ),
});

export interface KindPlace extends Place {
  /** Its id on OpenStreetMap, such as N10299602627. */
  mapId: string;
  /** Street and city. Many branches share one name. */
  where: string;
  km: number;
}

type Query = readonly (readonly [string, string | number])[];

async function request(path: string, query: Query, fetcher: typeof fetch) {
  const text = query.map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&');
  const { features } = resultsSchema.parse(await getJson(`${SERVER}/${path}?${text}`, fetcher));
  return features.filter(({ properties: { countrycode = 'PH' } }) => countrycode === 'PH');
}

/** True for kinds that are on the map. A friend's house is not. */
export const canSearchKind = (kind: Kind): boolean => kind.presets.length > 0 || kind.isOffice;

/**
 * Closest first. With no words, everything of this kind around the point. The second
 * server takes over when the first does not answer.
 */
export async function searchKind(
  kind: Kind,
  around: LatLng,
  words: string,
  fetcher: typeof fetch = fetch,
): Promise<KindPlace[]> {
  const found = await searchPhoton(kind, around, words, fetcher).catch(() =>
    searchNominatim(kind, around, words, fetcher),
  );
  const unique = [...new Map(found.map((place) => [place.mapId, place])).values()];
  unique.sort((a, b) => a.km - b.km);
  const wanted = words.trim() || (kind.presets.length > 0 ? '' : kind.name.en);
  if (!wanted) return unique;
  // The servers also guess at names that only look alike. Those go last, or for an
  // office, where only the right one will do, not at all.
  const right = unique.filter(({ name }) => isCalled(name, wanted));
  const rest = unique.filter((place) => !right.includes(place));
  return words.trim() || right.length === 0 ? [...right, ...rest] : right;
}

const partsOf = (text: string): string[] =>
  normalise(text)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
const SMALL_WORDS: ReadonlySet<string> = new Set(['of', 'the', 'and', 'ng', 'sa']);

/** "DFA Aseana" and "Department of Foreign Affairs" are both called DFA. */
function isCalled(name: string, wanted: string): boolean {
  const parts = partsOf(name);
  const asked = partsOf(wanted);
  const initials = parts.filter((part) => !SMALL_WORDS.has(part)).map((part) => part[0]);
  return (
    asked.every((word) => parts.some((part) => part.startsWith(word))) ||
    (asked.length === 1 && (asked[0]?.length ?? 0) > 2 && initials.join('').startsWith(asked[0]!))
  );
}

/** It knows a category by its plain name, such as "fast food". */
async function searchNominatim(
  kind: Kind,
  around: LatLng,
  words: string,
  fetcher: typeof fetch,
): Promise<KindPlace[]> {
  const categories = kind.presets.map((preset) => (preset.split('/')[1] ?? '').replace(/_/g, ' '));
  const names = words.trim() ? [words.trim()] : categories.length > 0 ? categories : [kind.name.en];
  const found: KindPlace[] = [];
  for (const name of names.slice(0, MAX_CATEGORIES)) {
    for (const place of await searchInside(name, around, fetcher)) {
      const [title = '', ...where] = place.name.split(', ');
      const km = distanceKm(around, place.at);
      found.push({ mapId: place.mapId, name: title, where: where.join(', '), at: place.at, km });
    }
  }
  return found;
}

async function searchPhoton(
  kind: Kind,
  around: LatLng,
  words: string,
  fetcher: typeof fetch,
): Promise<KindPlace[]> {
  const text = words.trim().slice(0, 100);
  const center: Query = [
    ['lat', around.lat],
    ['lon', around.lng],
  ];
  const tags: Query = kind.presets.map((preset) => ['osm_tag', preset.replace('/', ':')] as const);
  const named = (name: string): Query => [
    ['q', name],
    ...center,
    ['bbox', PHILIPPINES],
    ['limit', MAX_FOUND],
  ];

  let found;
  if (text === '' && tags.length > 0) {
    const near: Query = [...center, ['radius', RADIUS_KM], ['limit', MAX_NEAR]];
    found = await request('reverse', [...near, ...tags], fetcher);
  } else {
    // Offices have no category of their own, so they are found by their name.
    found = await request('api', [...named(text || kind.name.en), ...tags], fetcher);
    if (found.length === 0 && tags.length > 0) found = await request('api', named(text), fetcher);
  }

  return found.flatMap(({ geometry, properties }): KindPlace[] => {
    const { name, street, district, city, county } = properties;
    if (!name) return [];
    const [lng, lat] = geometry.coordinates;
    const where = [street, city ?? district ?? county].filter(Boolean).join(', ');
    return [
      {
        mapId: `${properties.osm_type}${properties.osm_id}`,
        name: name.slice(0, 80),
        where,
        at: { lat, lng },
        km: distanceKm(around, { lat, lng }),
      },
    ];
  });
}

/** Towns, cities, and provinces with this name. */
export async function searchAreas(words: string, fetcher: typeof fetch = fetch): Promise<Place[]> {
  const text = words.trim().slice(0, 60);
  if (text.length < 3) return [];
  return photonAreas(text, fetcher).catch(async () =>
    (await searchPlaces(text, null, fetcher)).slice(0, MAX_AREAS),
  );
}

async function photonAreas(text: string, fetcher: typeof fetch): Promise<Place[]> {
  const found = await request(
    'api',
    [
      ['q', text],
      ['bbox', PHILIPPINES],
      ['limit', MAX_AREAS],
      ...AREA_LAYERS.map((layer) => ['layer', layer] as const),
    ],
    fetcher,
  );
  const areas = found.flatMap(({ geometry, properties }): Place[] => {
    const { name, city, county, state } = properties;
    if (!name) return [];
    const [lng, lat] = geometry.coordinates;
    const inside = [city, county, state].find((other) => other && other !== name);
    return [{ name: [name, inside].filter(Boolean).join(', ').slice(0, 80), at: { lat, lng } }];
  });
  return [...new Map(areas.map((area) => [area.name, area])).values()];
}
