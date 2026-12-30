/**
 * Sorts places from OpenStreetMap into one short list per town. No place, town,
 * or category is named here. Categories come from `rules.json` and from
 * OpenStreetMap's own tag list.
 */

export type Tags = Readonly<Record<string, string>>;
export interface Point {
  lat: number;
  lng: number;
}
export interface Box {
  south: number;
  west: number;
  north: number;
  east: number;
}
/** One thing on the map. */
export interface Feature {
  id: string;
  tags: Tags;
  box: Box;
}
/** Categories of OpenStreetMap's editor, by id. `*` allows any value. */
export type Presets = Readonly<Record<string, { tags: Tags }>>;

export interface ExploreRules {
  nearKm: number;
  spotKm: number;
  most: number;
  biggestKm: number;
  knownFrom: number;
  /** How far a page's position may be from the place with the same name. */
  samePageKm: number;
  /** Nothing is listed this close to an active volcano. */
  volcanoKm: number;
  /** Categories that are never listed, even with another category. */
  never: readonly string[];
  interests: readonly {
    id: string;
    isUsual: boolean;
    presets: readonly string[];
    ifKnown: readonly string[];
  }[];
}

export interface Place extends Point {
  name: string;
  interest: string;
  /** Yearly readers of its encyclopedia page. 1 when it has a page nobody opened, 0 when none. */
  readers: number;
  /** Its encyclopedia page. Two entries with one page are the same place. */
  page: string;
  /** How many useful facts the map has. */
  details: number;
  hours: string;
  phone: string;
}

export interface Area extends Point {
  id: string;
  name: string;
  otherNames: string[];
  /** Region, province, city, town, island, or spot. */
  type: string;
  readers: number;
  box: Box;
  /** Border lines, or null when the map only has a point. */
  border: readonly (readonly Point[])[] | null;
  /** Province or region it is in. */
  inside: string;
}

export type Row = [string, string, number, number, number, string, string];
export interface AreaFile {
  places: Row[];
  /** Places just outside, for towns with few of their own. */
  near: Row[];
}

const KM_PER_DEGREE = 111.2;
export const distanceKm = (a: Point, b: Point): number =>
  KM_PER_DEGREE *
  Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180));

export const centreOf = ({ south, west, north, east }: Box): Point => ({
  lat: (south + north) / 2,
  lng: (west + east) / 2,
});
export const isInBox = ({ lat, lng }: Point, box: Box): boolean =>
  lat >= box.south && lat <= box.north && lng >= box.west && lng <= box.east;
const sizeKm = ({ south, west, north, east }: Box): number =>
  distanceKm({ lat: south, lng: west }, { lat: north, lng: east });

/** Counts border crossings going east. An odd number means inside. */
export function isInside(point: Point, area: Pick<Area, 'box' | 'border'>): boolean {
  if (!isInBox(point, area.box)) return false;
  if (!area.border) return true;
  let inside = false;
  for (const line of area.border) {
    for (let i = 1; i < line.length; i += 1) {
      const a = line[i - 1] as Point;
      const b = line[i] as Point;
      if (a.lat > point.lat === b.lat > point.lat) continue;
      const crossing = a.lng + ((point.lat - a.lat) / (b.lat - a.lat)) * (b.lng - a.lng);
      if (crossing > point.lng) inside = !inside;
    }
  }
  return inside;
}

/** Drops points closer than `gapKm`, so borders stay small. Ends are kept, so lines still meet. */
export const simplify = (line: readonly Point[], gapKm: number): Point[] => {
  const kept: Point[] = [];
  line.forEach((point, index) => {
    const last = kept.at(-1);
    if (!last || index === line.length - 1 || distanceKm(last, point) >= gapKm) kept.push(point);
  });
  return kept;
};

const tagsOf = (preset: string, presets: Presets): [string, string][] => {
  const found = presets[preset];
  if (!found) throw new Error(`OpenStreetMap has no category "${preset}"`);
  return Object.entries(found.tags);
};
const fits = (tags: Tags, wanted: readonly [string, string][]): boolean =>
  wanted.every(([key, value]) => (value === '*' ? key in tags : tags[key] === value));

/** Overpass filters for these categories. Uncommon ones must have an encyclopedia page. */
export function filtersFor(rules: ExploreRules, presets: Presets): string[] {
  const filter = (preset: string): string =>
    tagsOf(preset, presets)
      .map(([key, value]) => (value === '*' ? `["${key}"]` : `["${key}"="${value}"]`))
      .join('');
  return rules.interests.flatMap(({ presets: usual, ifKnown }) => [
    ...usual.map(filter),
    ...ifKnown.flatMap((preset) =>
      ['["wikidata"]', '["wikipedia"]'].map((k) => filter(preset) + k),
    ),
  ]);
}

/**
 * Pages that describe a brand or a group instead of one place. Shops of one
 * chain share a page, and the whole brand being famous says nothing about them.
 */
export function sharedPages(features: readonly Feature[], biggestKm: number): Set<string> {
  const first = new Map<string, Point>();
  const shared = new Set<string>();
  for (const { tags, box } of features) {
    if (tags['brand:wikidata']) shared.add(tags['brand:wikidata']);
    if (tags['operator:wikidata']) shared.add(tags['operator:wikidata']);
    // A sight can share its page with the wide protected area around it.
    if (!tags.wikidata || sizeKm(box) > biggestKm) continue;
    const at = centreOf(box);
    const known = first.get(tags.wikidata);
    if (!known) first.set(tags.wikidata, at);
    else if (distanceKm(known, at) > SAME_PLACE_KM) shared.add(tags.wikidata);
  }
  return shared;
}
const SAME_PLACE_KM = 2;

/** An encyclopedia page about something with a position. */
export interface Page extends Point {
  id: string;
  name: string;
}

/**
 * Many famous places are on the map without a link to their page. Each page is
 * given to the nearest sight with exactly its name.
 */
export function withPages(
  features: readonly Feature[],
  pages: readonly Page[],
  rules: ExploreRules,
  presets: Presets,
): Feature[] {
  const sights = rules.interests
    .filter((interest) => interest.isUsual)
    .flatMap((interest) => interest.presets.map((preset) => tagsOf(preset, presets)));
  // A page can belong to something that is not listed, such as a whole range of hills.
  const linked = new Set(
    toPlaces(features, new Map(), rules, presets).flatMap(({ page }) => page || []),
  );
  const byName = new Map<string, Feature[]>();
  for (const feature of features) {
    const { tags } = feature;
    if (tags.wikidata || !sights.some((wanted) => fits(tags, wanted))) continue;
    const name = plain(tags.name ?? '');
    byName.set(name, [...(byName.get(name) ?? []), feature]);
  }
  const found = new Map<string, string>();
  for (const page of pages) {
    if (linked.has(page.id)) continue;
    const [nearest] = (byName.get(plain(page.name)) ?? [])
      .map((feature) => ({ feature, km: distanceKm(centreOf(feature.box), page) }))
      .filter(({ km }) => km <= rules.samePageKm)
      .sort((a, b) => a.km - b.km);
    if (nearest) found.set(nearest.feature.id, page.id);
  }
  return features.map((feature) => {
    const page = found.get(feature.id);
    return page ? { ...feature, tags: { ...feature.tags, wikidata: page } } : feature;
  });
}

const USEFUL = ['website', 'contact:website', 'opening_hours', 'phone', 'contact:phone', 'image'];

/** Turns things on the map into places to visit, leaving out what nobody can visit. */
export function toPlaces(
  features: readonly Feature[],
  readers: ReadonlyMap<string, number>,
  rules: ExploreRules,
  presets: Presets,
  volcanoes: readonly Point[] = [],
): Place[] {
  const shared = sharedPages(features, rules.biggestKm);
  const never = rules.never.map((preset) => tagsOf(preset, presets));
  const kinds = rules.interests.map(({ id, presets: usual, ifKnown }) => ({
    id,
    usual: usual.map((preset) => tagsOf(preset, presets)),
    ifKnown: ifKnown.map((preset) => tagsOf(preset, presets)),
  }));
  return features.flatMap(({ tags, box }): Place[] => {
    const name = (tags.name ?? '').trim().slice(0, 80);
    const isShared = tags.wikidata !== undefined && shared.has(tags.wikidata);
    const hasPage = !isShared && Boolean(tags.wikidata ?? tags.wikipedia);
    const views = hasPage ? Math.max(1, readers.get(tags.wikidata ?? '') ?? 0) : 0;
    const interest =
      kinds.find(({ usual }) => usual.some((wanted) => fits(tags, wanted))) ??
      kinds.find(({ ifKnown }) => hasPage && ifKnown.some((wanted) => fits(tags, wanted)));
    const isClosed =
      /^(private|no)$/.test(tags.access ?? '') ||
      tags.disused === 'yes' ||
      tags.abandoned === 'yes';
    if (!name || !interest || isClosed || sizeKm(box) > rules.biggestKm) return [];
    if (never.some((wanted) => fits(tags, wanted))) return [];
    const { lat, lng } = centreOf(box);
    if (volcanoes.some((top) => distanceKm(top, { lat, lng }) <= rules.volcanoKm)) return [];
    return [
      {
        name,
        interest: interest.id,
        lat: Number(lat.toFixed(5)),
        lng: Number(lng.toFixed(5)),
        readers: views,
        page: hasPage ? (tags.wikidata ?? '') : '',
        details: USEFUL.filter((key) => tags[key]).length,
        hours: (tags.opening_hours ?? '').slice(0, 120),
        phone: (tags.phone ?? tags['contact:phone'] ?? '').slice(0, 40),
      },
    ];
  });
}

const plain = (name: string): string =>
  name
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');

/** Best first: most read, then best described, then nearest. */
function rank(places: readonly Place[], from: Point, most: number): Place[] {
  const sorted = places
    .map((place) => ({ place, km: distanceKm(place, from) }))
    .sort(
      (a, b) =>
        b.place.readers - a.place.readers || b.place.details - a.place.details || a.km - b.km,
    );
  const kept: Place[] = [];
  const count = new Map<string, number>();
  for (const { place } of sorted) {
    const used = count.get(place.interest) ?? 0;
    const isRepeat = kept.some(
      (other) =>
        (place.page !== '' && other.page === place.page) ||
        (plain(other.name) === plain(place.name) && distanceKm(other, place) < SAME_PLACE_KM / 2),
    );
    if (used >= most || isRepeat) continue;
    count.set(place.interest, used + 1);
    kept.push(place);
  }
  return kept;
}

const toRow = ({ name, interest, lat, lng, readers, hours, phone }: Place): Row => [
  name,
  interest,
  lat,
  lng,
  readers,
  hours,
  phone,
];

/** Places inside an area and the best ones just outside. `towns` settle areas without a border. */
export function listFor(
  area: Area,
  places: readonly Place[],
  towns: readonly Area[],
  rules: ExploreRules,
): AreaFile {
  const isOwn = (place: Place): boolean => {
    if (area.border || area.type === ISLAND) return isInside(place, area);
    const km = distanceKm(place, area);
    if (area.type === SPOT) return km <= rules.spotKm;
    return (
      km <= rules.nearKm &&
      towns.every((other) =>
        other.id === area.id
          ? true
          : other.border
            ? !isInside(place, other)
            : distanceKm(place, other) >= km,
      )
    );
  };
  const reach = rules.nearKm / KM_PER_DEGREE + 0.02;
  const around: Box = {
    south: area.box.south - reach,
    north: area.box.north + reach,
    west: area.box.west - reach,
    east: area.box.east + reach,
  };
  const close = places.filter(
    // An island is not a place to visit on itself.
    (place) => isInBox(place, around) && plain(place.name) !== plain(area.name),
  );
  const own = close.filter(isOwn);
  const ownSet = new Set(own);
  const outside = close.filter(
    (place) => !ownSet.has(place) && distanceKm(place, area) <= rules.nearKm,
  );
  const nearMost = Math.ceil(rules.most / 4);
  return {
    places: rank(own, area, rules.most).map(toRow),
    near: rank(outside, area, nearMost).map(toRow),
  };
}

export const ISLAND = 'island';
export const SPOT = 'spot';

/**
 * "Cavite City" is also called "Cavite". The map says it is a "component_city",
 * so the word it shares with its type is not part of the name.
 */
function shortName({ name = '', border_type: type = '' }: Tags): string {
  const kinds = type.toLowerCase().split('_').filter(Boolean);
  const words = name.split(' ');
  const rest = words.filter((word) => !kinds.includes(word.toLowerCase()));
  return rest.length < words.length ? rest.join(' ').replace(/^of /, '') : '';
}

const NAME_KEYS = ['short_name', 'alt_name', 'name:en', 'name:fil', 'name:tl', 'name:ceb'];
export const otherNamesOf = (tags: Tags): string[] => [
  ...new Set(
    [...NAME_KEYS.flatMap((key) => (tags[key] ?? '').split(';')), shortName(tags)]
      .map((name) => name.trim().slice(0, 80))
      .filter((name) => name && name !== tags.name),
  ),
];

/** Smallest of `parents` that holds this area. */
export function parentOf(area: Area, parents: readonly Area[]): string {
  const holding = parents
    .filter((parent) => parent.id !== area.id && isInside(area, parent))
    .sort((a, b) => sizeKm(a.box) - sizeKm(b.box));
  return holding[0]?.name ?? '';
}
