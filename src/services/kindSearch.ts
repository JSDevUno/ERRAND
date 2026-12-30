import { z } from 'zod';

import { distanceKm, type LatLng } from '@/engine';
import type { Kind } from '@/rules/schema';
import type { Place } from '@/trip/model';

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
  const response = await fetcher(`${SERVER}/${path}?${text}`, {
    headers: { 'User-Agent': 'E-Lakad/1.1 (https://github.com/JSDevUno/ERRAND)' },
  });
  if (!response.ok) throw new Error(`Category search failed: ${response.status}`);
  const { features } = resultsSchema.parse(await response.json());
  return features.filter(({ properties: { countrycode = 'PH' } }) => countrycode === 'PH');
}

/** True for kinds that are on the map. A friend's house is not. */
export const canSearchKind = (kind: Kind): boolean => kind.presets.length > 0 || kind.isOffice;

/** Closest first. With no words, everything of this kind around the point. */
export async function searchKind(
  kind: Kind,
  around: LatLng,
  words: string,
  fetcher: typeof fetch = fetch,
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

  const places = found.flatMap(({ geometry, properties }): KindPlace[] => {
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
  const unique = [...new Map(places.map((place) => [place.mapId, place])).values()];
  return unique.sort((a, b) => a.km - b.km);
}

/** Towns, cities, and provinces with this name. */
export async function searchAreas(words: string, fetcher: typeof fetch = fetch): Promise<Place[]> {
  const text = words.trim().slice(0, 60);
  if (text.length < 3) return [];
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
