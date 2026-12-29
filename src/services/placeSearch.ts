import { z } from 'zod';

import type { OpenHours } from '@/engine';
import type { Place } from '@/trip/model';
import { parseOpeningHours } from './openingHours';

/**
 * OpenStreetMap search. Its rules: one request per second, only when the user
 * asks, and say which app is calling. Never call this while typing.
 */
const SERVER = 'https://nominatim.openstreetmap.org/search';
const MIN_GAP_MS = 1100;
let lastCall = 0;

const resultsSchema = z.array(
  z.object({
    display_name: z.string(),
    lat: z.coerce.number(),
    lon: z.coerce.number(),
    extratags: z.record(z.string(), z.string()).nullish(),
  }),
);

export interface FoundPlace extends Place {
  hours: (OpenHours | null)[] | null;
  phone: string | null;
}

export async function searchPlaces(
  query: string,
  fetcher: typeof fetch = fetch,
): Promise<FoundPlace[]> {
  const text = query.trim().slice(0, 100);
  if (text.length < 3) return [];
  const wait = lastCall + MIN_GAP_MS - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastCall = Date.now();

  const url = `${SERVER}?format=jsonv2&limit=6&extratags=1&countrycodes=ph&q=${encodeURIComponent(text)}`;
  const response = await fetcher(url, {
    headers: { 'User-Agent': 'E-Lakad/1.1 (https://github.com/JSDevUno/ERRAND)' },
  });
  if (!response.ok) throw new Error(`Place search failed: ${response.status}`);
  return resultsSchema.parse(await response.json()).map((item) => ({
    name: item.display_name.split(', ').slice(0, 3).join(', ').slice(0, 120),
    at: { lat: item.lat, lng: item.lon },
    hours: parseOpeningHours(item.extratags?.opening_hours ?? ''),
    phone: cleanPhone(item.extratags?.phone ?? item.extratags?.['contact:phone']),
  }));
}

/** Keeps only characters that can be dialled. */
function cleanPhone(value: string | undefined): string | null {
  const phone = value?.split(/[;,/]/)[0]?.replace(/[^\d+]/g, '') ?? '';
  return phone.length >= 7 && phone.length <= 16 ? phone : null;
}
