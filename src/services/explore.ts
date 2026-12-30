import { z } from 'zod';

import { addDays, type IsoDate } from '@/engine';
import type { Area, AreaList, Sight } from '@/trip/explore';

/**
 * Lists of places to visit. GitHub makes them once a week from OpenStreetMap.
 * They are plain files on a public file network, so any number of phones can
 * read them, and each phone only gets the area its user asked for.
 */
const HOSTS = [
  'https://cdn.jsdelivr.net/gh/JSDevUno/ERRAND@explore-data',
  'https://raw.githubusercontent.com/JSDevUno/ERRAND/explore-data',
] as const;
const TIMEOUT_MS = 12_000;
const MAX_LENGTH = 3_000_000;
const INDEX = 'index';

const text = z.string().max(120);
const lat = z.number().min(-90).max(90);
const lng = z.number().min(-180).max(180);
const count = z.number().min(0);
/** Becomes part of an address, so only letters and numbers are allowed. */
const areaId = z.string().regex(/^[a-z]\d{1,20}$/);

const indexSchema = z.object({
  format: z.literal(1),
  updated: z.iso.date(),
  areas: z
    .array(
      z
        .tuple([areaId, text.min(1), z.array(text).max(40), text, text, lat, lng, count, count])
        .transform(([id, name, otherNames, type, inside, atLat, atLng, readers, places]): Area => ({
          id,
          name,
          otherNames,
          type,
          inside,
          at: { lat: atLat, lng: atLng },
          readers,
          count: places,
        })),
    )
    .min(1)
    .max(20_000),
});
export type AreaIndex = z.output<typeof indexSchema>;

const sights = z
  .array(
    z
      .tuple([text.min(1), text, lat, lng, count, z.string().max(200), text])
      .transform(([name, interest, atLat, atLng, readers, hours, phone]): Sight => ({
        name,
        interest,
        at: { lat: atLat, lng: atLng },
        readers,
        hours,
        phone,
      })),
  )
  .max(5000);
const listSchema = z.object({ format: z.literal(1), places: sights, near: sights });

/** A downloaded file kept on the phone. */
export interface SavedFile {
  text: string;
  /** Which weekly list it belongs to, or for the index, the day it was downloaded. */
  version: string;
}
export interface FileStore {
  read(name: string): Promise<SavedFile | null>;
  write(name: string, file: SavedFile): Promise<void>;
}

export class OfflineError extends Error {
  override name = 'OfflineError';
}

function parse<T>(schema: z.ZodType<T>, source: string): T | null {
  try {
    const result = schema.safeParse(JSON.parse(source));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

/** Gets a file from the first host that has a usable one. */
async function download<T>(
  path: string,
  schema: z.ZodType<T>,
  fetcher: typeof fetch,
): Promise<{ text: string; data: T }> {
  for (const host of HOSTS) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
    try {
      const response = await fetcher(`${host}/${path}.json`, { signal: abort.signal });
      const body = response.ok ? await response.text() : '';
      const data = body.length <= MAX_LENGTH ? parse(schema, body) : null;
      if (data) return { text: body, data };
    } catch {
      // The next host may still answer.
    } finally {
      clearTimeout(timer);
    }
  }
  throw new OfflineError(`Could not get ${path}`);
}

/** Names of all areas. Uses the saved copy until it is `refreshDays` old, or when offline. */
export async function loadIndex(
  files: FileStore,
  { today, refreshDays }: { today: IsoDate; refreshDays: number },
  fetcher: typeof fetch = fetch,
): Promise<AreaIndex> {
  const file = await files.read(INDEX);
  const saved = file && parse(indexSchema, file.text);
  // A date in the future means the phone's clock was changed.
  const isFresh = file && file.version <= today && today < addDays(file.version, refreshDays);
  if (saved && isFresh) return saved;
  try {
    const { text: body, data } = await download(INDEX, indexSchema, fetcher);
    await files.write(INDEX, { text: body, version: today });
    return data;
  } catch (error) {
    if (saved) return saved;
    throw error;
  }
}

export interface LoadedList extends AreaList {
  /** Day the list was made. */
  updated: IsoDate;
}

/** Places in one area. A list from an earlier week is used only when offline. */
export async function loadList(
  area: Area,
  index: AreaIndex,
  files: FileStore,
  fetcher: typeof fetch = fetch,
): Promise<LoadedList> {
  const name = `areas/${area.id}`;
  const file = await files.read(name);
  const saved = file && parse(listSchema, file.text);
  if (saved && file.version === index.updated) return { ...saved, updated: file.version };
  try {
    const { text: body, data } = await download(name, listSchema, fetcher);
    await files.write(name, { text: body, version: index.updated });
    return { ...data, updated: index.updated };
  } catch (error) {
    if (saved) return { ...saved, updated: file.version };
    throw error;
  }
}
