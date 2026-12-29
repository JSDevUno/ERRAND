/**
 * Makes the lists of places to visit in the Philippines. GitHub runs this once a
 * week, so phones download one small ready-made file instead of each asking the
 * free shared map servers.
 *
 *   node tools/explore/build.ts <folder to write to>
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import type { ReadableStream } from 'node:stream/web';
import { createGunzip } from 'node:zlib';

import {
  type Area,
  type Box,
  centreOf,
  distanceKm,
  type ExploreRules,
  type Feature,
  type Page,
  filtersFor,
  isInBox,
  isInside,
  ISLAND,
  listFor,
  otherNamesOf,
  parentOf,
  type Point,
  type Presets,
  simplify,
  SPOT,
  type Tags,
  toPlaces,
  withPages,
} from './list.ts';

const MAP = 'https://overpass-api.de/api/interpreter';
const CATEGORIES =
  'https://cdn.jsdelivr.net/npm/@openstreetmap/id-tagging-schema@7/dist/presets.min.json';
const PAGES = 'https://query.wikidata.org/sparql';
const READERS = 'https://qrank.toolforge.org/download/qrank.csv.gz';
const AGENT = { 'User-Agent': 'E-Lakad/1.1 (https://github.com/JSDevUno/ERRAND)' };
/** South, west, north, east. */
const COUNTRY = [4.5, 116.7, 21.3, 126.8] as const;
/** Fewer than this means a server gave an incomplete answer. The old lists then stay. */
const FEWEST = { places: 5000, areas: 1500, readers: 1000 };
const BANDS = 6;
const BORDERS_AT_ONCE = 60;
const BORDER_GAP_KM = 0.1;

interface Element {
  type: string;
  id: number;
  tags?: Tags;
  lat?: number;
  lon?: number;
  bounds?: { minlat: number; minlon: number; maxlat: number; maxlon: number };
  members?: { type: string; geometry?: ({ lat: number; lon: number } | null)[] }[];
}

const pause = (seconds: number) => new Promise((done) => setTimeout(done, seconds * 1000));

async function askMap(query: string): Promise<Element[]> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const body = new URLSearchParams({ data: `[out:json][timeout:280];${query}` });
      const response = await fetch(MAP, { method: 'POST', headers: AGENT, body });
      if (!response.ok) throw new Error(`The map server answered ${response.status}`);
      const { elements, remark } = (await response.json()) as {
        elements: Element[];
        remark?: string;
      };
      // The server reports running out of time or memory in this field.
      if (remark) throw new Error(remark);
      return elements;
    } catch (error) {
      if (attempt === 4) throw error;
      console.log(`Try ${attempt} failed: ${String(error)}`);
      await pause(45 * attempt);
    }
  }
}

function toFeature({ type, id, tags = {}, lat, lon, bounds }: Element): Feature[] {
  const box: Box | null = bounds
    ? { south: bounds.minlat, west: bounds.minlon, north: bounds.maxlat, east: bounds.maxlon }
    : lat !== undefined && lon !== undefined
      ? { south: lat, west: lon, north: lat, east: lon }
      : null;
  return box ? [{ id: `${type[0]}${id}`, tags, box }] : [];
}

const inBand = (filters: readonly string[], from: number, to: number): string =>
  `(${filters.map((f) => `nwr${f}["name"](${from},${COUNTRY[1]},${to},${COUNTRY[3]});`).join('')});out tags bb qt;`;

async function getFeatures(filters: readonly string[]): Promise<Feature[]> {
  const found = new Map<string, Feature>();
  const [south, , north] = COUNTRY;
  const height = (north - south) / BANDS;
  for (let band = 0; band < BANDS; band += 1) {
    const from = south + band * height;
    for (const feature of (await askMap(inBand(filters, from, from + height))).flatMap(toFeature)) {
      found.set(feature.id, feature);
    }
    await pause(10);
  }
  return [...found.values()];
}

/** Border lines of each area, by id. */
async function getBorders(ids: readonly string[]): Promise<Map<string, Point[][]>> {
  const borders = new Map<string, Point[][]>();
  for (let from = 0; from < ids.length; from += BORDERS_AT_ONCE) {
    const some = ids.slice(from, from + BORDERS_AT_ONCE).map((id) => id.slice(1));
    for (const { id, members = [] } of await askMap(`rel(id:${some.join(',')});out geom qt;`)) {
      const lines = members
        .filter((member) => member.type === 'way' && member.geometry)
        .map((member) =>
          simplify(
            (member.geometry ?? []).flatMap((p) => (p ? [{ lat: p.lat, lng: p.lon }] : [])),
            BORDER_GAP_KM,
          ),
        );
      if (lines.length > 0) borders.set(`r${id}`, lines);
    }
    await pause(5);
  }
  return borders;
}

/** Every page of the English Wikipedia about something in the Philippines with a position. */
async function getPages(): Promise<Page[]> {
  const query = `SELECT ?item ?name ?at WHERE {
    ?item wdt:P17 wd:Q928; wdt:P625 ?at.
    ?page schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?name.
  }`;
  const response = await fetch(`${PAGES}?format=json&query=${encodeURIComponent(query)}`, {
    headers: AGENT,
  });
  if (!response.ok) throw new Error(`Wikidata answered ${response.status}`);
  const { results } = (await response.json()) as {
    results: { bindings: Record<'item' | 'name' | 'at', { value: string }>[] };
  };
  return results.bindings.flatMap(({ item, name, at }) => {
    const [lng, lat] = /^Point\((\S+) (\S+)\)$/.exec(at.value)?.slice(1).map(Number) ?? [];
    // "Luneta (park)" and "Burnham Park, Baguio" are titles. The name is the first part.
    const short = name.value.replace(/ \(.*\)$/, '').replace(/, .*$/, '');
    return lat === undefined || lng === undefined
      ? []
      : [{ id: item.value.split('/').pop() ?? '', name: short, lat, lng }];
  });
}

/** Yearly page views of the wanted pages. */
async function getReaders(wanted: ReadonlySet<string>): Promise<Map<string, number>> {
  const response = await fetch(READERS, { headers: AGENT });
  if (!response.ok || !response.body) throw new Error(`Page views answered ${response.status}`);
  const readers = new Map<string, number>();
  const text = Readable.fromWeb(response.body as ReadableStream).pipe(createGunzip());
  for await (const line of createInterface({ input: text })) {
    const [page = '', views] = line.split(',');
    if (wanted.has(page)) readers.set(page, Number(views));
  }
  return readers;
}

/** Regions, provinces, cities, towns, islands, and well-known neighbourhoods. */
async function getAreas(rules: ExploreRules, readers: (tags: Tags) => number, parts: AreaParts) {
  const toArea = (feature: Feature, type: string): Area => ({
    id: feature.id,
    name: (feature.tags.name ?? '').trim().slice(0, 80),
    otherNames: otherNamesOf(feature.tags),
    type,
    readers: readers(feature.tags),
    ...centreOf(feature.box),
    box: feature.box,
    border: null,
    inside: '',
  });
  const LEVELS: Readonly<Record<string, string>> = { 3: 'region', 4: 'province', 6: 'town' };
  const borders = await getBorders(parts.borders.map(({ id }) => id));
  const drawn = parts.borders.flatMap((feature): Area[] => {
    const type = LEVELS[feature.tags.admin_level ?? ''];
    const border = borders.get(feature.id);
    return type && border ? [{ ...toArea(feature, type), border }] : [];
  });

  const page = (feature: Feature) => feature.tags.wikidata;
  const drawnPages = new Map(parts.borders.map((feature) => [page(feature), feature.id]));
  const points: Area[] = [];
  for (const feature of parts.towns) {
    const drawnId = page(feature) && drawnPages.get(page(feature));
    const same = drawn.find((area) => area.id === drawnId);
    // The town centre is a better middle than the middle of its border.
    if (same) Object.assign(same, centreOf(feature.box));
    else points.push(toArea(feature, 'town'));
  }
  const towns = [...drawn.filter((area) => area.type === 'town'), ...points];
  const parents = drawn.filter((area) => area.type !== 'town');
  for (const area of [...drawn, ...points]) area.inside = parentOf(area, parents);

  const extra: Area[] = [];
  const isKnown = (area: Area): boolean => area.readers >= rules.knownFrom;
  for (const [features, type] of [
    [parts.islands, ISLAND],
    [parts.spots, SPOT],
  ] as const) {
    for (const area of features.map((feature) => toArea(feature, type)).filter(isKnown)) {
      // An island province is already listed as a province.
      const isListed = [...drawn, ...points, ...extra].some(
        (other) =>
          other.name === area.name &&
          (isInside(area, other) || isInBox(other, area.box) || distanceKm(area, other) < 5),
      );
      if (isListed) continue;
      const bordered = towns.filter((town) => town.border);
      area.inside = parentOf(area, type === SPOT ? [...parents, ...bordered] : parents);
      extra.push(area);
    }
  }
  return { towns, areas: [...drawn, ...points, ...extra].filter((area) => area.name) };
}

interface AreaParts {
  borders: Feature[];
  towns: Feature[];
  islands: Feature[];
  spots: Feature[];
}

async function getAreaParts(): Promise<AreaParts> {
  const box = `(${COUNTRY.join(',')})`;
  const ask = async (query: string) => {
    const found = (await askMap(query)).flatMap(toFeature);
    await pause(5);
    return found;
  };
  const isHere = ({ tags }: Feature) => !tags['is_in:country'] && tags.name !== undefined;
  return {
    borders: (
      await ask(
        `area["ISO3166-1"="PH"]["admin_level"="2"]->.ph;rel(area.ph)["boundary"="administrative"]["admin_level"~"^(3|4|6)$"]["name"];out tags bb;`,
      )
    ).filter(isHere),
    towns: await ask(
      `area["ISO3166-1"="PH"]["admin_level"="2"]->.ph;node(area.ph)["place"~"^(city|town|municipality)$"]["name"];out tags bb;`,
    ),
    islands: await ask(
      `nwr["place"~"^(island|islet|archipelago)$"]["wikidata"]["name"]${box};out tags bb;`,
    ),
    spots: await ask(
      `nwr["place"~"^(suburb|quarter|neighbourhood|village|locality|hamlet)$"]["wikidata"]["name"]${box};out tags bb;`,
    ),
  };
}

const folder = process.argv[2];
if (!folder) throw new Error('Give the folder to write to');
const { explore } = JSON.parse(
  readFileSync(new URL('../../rules.json', import.meta.url), 'utf8'),
) as { explore: ExploreRules };

const categories = await fetch(CATEGORIES, { headers: AGENT });
if (!categories.ok) throw new Error(`Categories answered ${categories.status}`);
const presets = (await categories.json()) as Presets;

const onMap = await getFeatures(filtersFor(explore, presets));
const known = await getPages();
const features = withPages(onMap, known, explore, presets);
console.log(`${features.length} things on the map, ${known.length} pages`);
const added = features.filter((feature, index) => feature !== onMap[index]);
console.log('CHOC', JSON.stringify(known.filter((p) => /Chocolate/.test(p.name))), JSON.stringify(onMap.filter((f) => /Chocolate Hills/.test(f.tags.name ?? '')).map((f) => [f.tags, f.box])));
console.log(`Linked by name: ${added.map(({ tags }) => tags.name).join(', ')}`);
const parts = await getAreaParts();
const pages = new Set(
  [...features, ...Object.values(parts).flat()].flatMap(({ tags }: Feature) => tags.wikidata ?? []),
);
const readers = await getReaders(pages);
console.log(`Page views for ${readers.size} of ${pages.size} pages`);
const { towns, areas } = await getAreas(explore, (t) => readers.get(t.wikidata ?? '') ?? 0, parts);
const volcanoes = (
  await askMap(
    `nwr["natural"="volcano"]["volcano:status"="active"](${COUNTRY.join(',')});out tags bb;`,
  )
).flatMap(toFeature);
console.log(`Active volcanoes: ${volcanoes.map(({ tags }) => tags.name).join(', ')}`);
const places = toPlaces(
  features,
  readers,
  explore,
  presets,
  volcanoes.map(({ box }) => centreOf(box)),
);
console.log(`${places.length} places, ${areas.length} areas`);
if (places.length < FEWEST.places || areas.length < FEWEST.areas || readers.size < FEWEST.readers) {
  throw new Error('Too little was found. Keeping the old lists.');
}

const updated = new Date().toISOString().slice(0, 10);
rmSync(folder, { recursive: true, force: true });
mkdirSync(join(folder, 'areas'), { recursive: true });
const listed = [];
for (const area of areas) {
  const list = listFor(area, places, towns, explore);
  listed.push([
    area.id,
    area.name,
    area.otherNames,
    area.type,
    area.inside,
    Number(area.lat.toFixed(4)),
    Number(area.lng.toFixed(4)),
    area.readers,
    // With none, the app says so without another download.
    list.places.length,
  ]);
  writeFileSync(join(folder, 'areas', `${area.id}.json`), JSON.stringify({ format: 1, ...list }));
}
writeFileSync(
  join(folder, 'index.json'),
  JSON.stringify({
    format: 1,
    updated,
    source: 'OpenStreetMap contributors (ODbL), QRank (CC0)',
    areas: listed,
  }),
);
