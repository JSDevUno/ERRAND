import { createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
const AGENT = 'E-Lakad/1.1 (https://github.com/JSDevUno/ERRAND)';
const box = '(4.5,116.7,21.3,126.8)';
async function ask(q) {
  for (let i = 1; ; i++) {
    const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'User-Agent': AGENT }, body: new URLSearchParams({ data: `[out:json][timeout:280];${q}` }) });
    const j = r.ok ? await r.json() : null;
    if (j && !j.remark) return j.elements;
    if (i === 4) throw new Error(`overpass ${r.status} ${j?.remark}`);
    await new Promise((f) => setTimeout(f, 45000 * i));
  }
}
const keys = ['tourism', 'natural', 'leisure', 'historic', 'waterway', 'amenity', 'shop'];
const sights = await ask(`(${keys.map((k) => `nwr["${k}"]["wikidata"]["name"]${box};`).join('')});out center tags;`);
console.log('RK with wikidata', sights.length);
const areas = await ask(`rel["boundary"="administrative"]["admin_level"~"^(3|4|5|6)$"]["name"]${box};out tags bb;`);
const count = {}; for (const a of areas) count[a.tags.admin_level] = (count[a.tags.admin_level] ?? 0) + 1;
console.log('RK areas', JSON.stringify(count));
for (const n of ['Cavite', 'Cavite City', 'Tagaytay', 'Cebu City', 'San Jose', 'Batangas', 'Boracay', 'Bulalacao', 'Metro Manila'])
  console.log('RK area', n, JSON.stringify(areas.filter((a) => a.tags.name === n).slice(0, 4).map((a) => [a.id, a.tags, a.bounds])));
const places = await ask(`nwr["place"~"^(city|town|municipality|island|islet|archipelago)$"]["name"]${box};out center tags;`);
const pc = {}; for (const a of places) pc[a.tags.place] = (pc[a.tags.place] ?? 0) + 1;
console.log('RK places', JSON.stringify(pc));
for (const n of ['Boracay', 'Siargao', 'San Jose', 'Bulalacao', 'Tagaytay']) console.log('RK place', n, JSON.stringify(places.filter((a) => a.tags.name.startsWith(n)).slice(0, 4).map((a) => [a.type, a.tags, a.center ?? [a.lat, a.lon]])));
const want = new Set([...sights, ...areas, ...places].map((s) => s.tags.wikidata).filter(Boolean));
const res = await fetch('https://qrank.toolforge.org/download/qrank.csv.gz', { headers: { 'User-Agent': AGENT } });
console.log('RK qrank', res.status, res.headers.get('last-modified'), res.headers.get('content-length'), res.headers.get('etag'));
const rank = new Map();
for await (const line of createInterface({ input: Readable.fromWeb(res.body).pipe(createGunzip()) })) {
  const [id, n] = line.split(','); if (want.has(id)) rank.set(id, +n);
}
console.log('RK matched', rank.size, 'of', want.size);
const at = (s) => s.center ?? { lat: s.lat, lon: s.lon };
const kind = (t) => keys.filter((k) => t[k]).map((k) => `${k}=${t[k]}`).join('+');
for (const [n, a, b, r] of [['Tagaytay', 14.115, 120.962, 12], ['Baguio', 16.4119, 120.5933, 10], ['Manila', 14.59, 120.98, 8], ['Cebu City', 10.3103, 123.8939, 12], ['Vigan', 17.5747, 120.3869, 10], ['Batangas City', 13.7565, 121.0583, 20], ['Sagada', 17.0836, 120.9003, 12], ['El Nido', 11.18, 119.39, 20], ['Boracay', 11.9674, 121.9248, 6], ['Bulalacao', 12.3256, 121.3431, 20]]) {
  const near = sights.filter((s) => Math.hypot((at(s).lat - a) * 111, (at(s).lon - b) * 107) < r).sort((x, y) => (rank.get(y.tags.wikidata) ?? 0) - (rank.get(x.tags.wikidata) ?? 0));
  console.log('RK', n, near.length, near.slice(0, 22).map((s) => `${s.tags.name} [${kind(s.tags)}] ${rank.get(s.tags.wikidata) ?? 0}`).join(' | '));
}
