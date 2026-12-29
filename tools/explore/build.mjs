/**
 * Makes the list of places to visit in the Philippines from OpenStreetMap.
 * GitHub runs this once a week, so phones download small ready-made files
 * instead of each asking the free shared server.
 *
 *   node tools/explore/build.mjs <folder to write to>
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SERVER = 'https://overpass-api.de/api/interpreter';
const AGENT = 'E-Lakad/1.1 (https://github.com/JSDevUno/ERRAND)';
/** South, west, north, east. */
const COUNTRY = [4.5, 116.7, 21.3, 126.8];
/** Tiles are a quarter of a degree wide, about 27 km. */
const TILES_PER_DEGREE = 4;
/** Fewer than this means the server gave an incomplete answer. */
const FEWEST_PLACES = 5000;

const SIGHTS = [
  '["tourism"~"^(attraction|viewpoint|museum|theme_park|zoo|aquarium|gallery|picnic_site)$"]',
  '["natural"~"^(beach|hot_spring|cave_entrance|volcano|peak)$"]',
  '["waterway"="waterfall"]',
  '["leisure"~"^(park|garden|nature_reserve|water_park|beach_resort)$"]',
  '["historic"~"^(monument|castle|fort|ruins|church|archaeological_site|lighthouse|building|city_gate|shrine)$"]',
  '["amenity"="marketplace"]',
  '["shop"="mall"]',
  '["amenity"="place_of_worship"]["wikidata"]',
  '["amenity"="place_of_worship"]["heritage"]',
];
const FOOD = ['["amenity"~"^(restaurant|cafe)$"]'];

/** Places that are listed on the map but do not welcome visitors. */
const NOT_FOR_VISITORS =
  /\b(private|convent|seminary|novitiate|postulancy|formation|congregation|sisters|residence|subdivision|homeowners|clubhouse|retreat house|staff house|for sale)\b/i;

function interestOf(tags) {
  const { tourism, natural, leisure, historic, amenity, waterway, shop } = tags;
  if (amenity === 'restaurant') return 'food';
  if (amenity === 'cafe') return 'cafe';
  if (amenity === 'place_of_worship' || historic === 'church') return 'church';
  if (natural === 'peak' || natural === 'volcano') return 'hike';
  if (natural === 'beach' || leisure === 'beach_resort') return 'beach';
  if (tourism === 'viewpoint') return 'view';
  if (/theme_park|zoo|aquarium/.test(tourism ?? '') || leisure === 'water_park') return 'fun';
  if (/museum|gallery/.test(tourism ?? '') || historic) return 'culture';
  if (waterway === 'waterfall' || natural || leisure || tourism === 'picnic_site') return 'nature';
  if (amenity === 'marketplace' || shop === 'mall') return 'shop';
  return 'sight';
}

/** 2 has its own encyclopedia page, 1 has useful details, 0 has only a name. */
function scoreOf(tags) {
  if (tags.wikidata || tags.wikipedia) return 2;
  return tags.website || tags.opening_hours || tags.image || tags.heritage ? 1 : 0;
}

const pause = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

async function ask(filters, [south, west, north, east]) {
  const parts = filters.map((f) => `nwr${f}["name"](${south},${west},${north},${east});`).join('');
  const body = new URLSearchParams({ data: `[out:json][timeout:280];(${parts});out center tags;` });
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(SERVER, {
        method: 'POST',
        headers: { 'User-Agent': AGENT },
        body,
      });
      if (!response.ok) throw new Error(`Server answered ${response.status}`);
      const { elements, remark } = await response.json();
      // The server reports running out of time or memory in this field.
      if (remark) throw new Error(remark);
      return elements;
    } catch (error) {
      if (attempt === 4) throw error;
      console.log(`Try ${attempt} failed: ${error.message}`);
      await pause(45 * attempt);
    }
  }
}

function toPlace({ tags, center, lat, lon }) {
  const at = center ?? { lat, lon };
  const name = tags.name.trim().slice(0, 80);
  const score = scoreOf(tags);
  const isClosed = tags.access === 'private' || tags.access === 'no' || tags.disused === 'yes';
  // Thousands of small hills have a name but no trail.
  if (tags.natural === 'peak' && score === 0) return null;
  if (!name || isClosed || (score < 2 && NOT_FOR_VISITORS.test(name))) return null;
  return {
    name,
    interest: interestOf(tags),
    lat: Number(at.lat.toFixed(5)),
    lng: Number(at.lon.toFixed(5)),
    score,
    hours: (tags.opening_hours ?? '').slice(0, 120),
    phone: (tags.phone ?? tags['contact:phone'] ?? '').slice(0, 40),
  };
}

const plain = (name) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const isSamePlace = (a, b) =>
  plain(a.name) === plain(b.name) && Math.hypot(a.lat - b.lat, a.lng - b.lng) < 0.003;

function byTile(places) {
  const tiles = new Map();
  for (const place of places.sort((a, b) => b.score - a.score)) {
    const key = `${Math.floor(place.lat * TILES_PER_DEGREE)}_${Math.floor(place.lng * TILES_PER_DEGREE)}`;
    const tile = tiles.get(key) ?? [];
    if (!tile.some((other) => isSamePlace(other, place))) tile.push(place);
    tiles.set(key, tile);
  }
  return tiles;
}

const folder = process.argv[2];
if (!folder) throw new Error('Give the folder to write to');

const [south, west, north, east] = COUNTRY;
const elements = await ask(SIGHTS, COUNTRY);
const BANDS = 6;
for (let band = 0; band < BANDS; band += 1) {
  await pause(10);
  const height = (north - south) / BANDS;
  const from = south + band * height;
  elements.push(...(await ask(FOOD, [from, west, from + height, east])));
}

const places = elements.map(toPlace).filter(Boolean);
if (places.length < FEWEST_PLACES)
  throw new Error(`Only ${places.length} places. Keeping the old list.`);

const tiles = byTile(places);
rmSync(join(folder, 'tiles'), { recursive: true, force: true });
mkdirSync(join(folder, 'tiles'), { recursive: true });
for (const [key, list] of tiles) {
  const rows = list.map((p) => [p.name, p.interest, p.lat, p.lng, p.score, p.hours, p.phone]);
  writeFileSync(join(folder, 'tiles', `${key}.json`), JSON.stringify(rows));
}
writeFileSync(
  join(folder, 'index.json'),
  JSON.stringify({
    format: 1,
    updated: new Date().toISOString().slice(0, 10),
    source: 'OpenStreetMap contributors, ODbL',
    tiles: [...tiles.keys()].sort(),
  }),
);
console.log(`${places.length} places in ${tiles.size} tiles`);
