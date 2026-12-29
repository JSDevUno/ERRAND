import { distanceKm } from '@/engine';
import { bundledRules as rules } from '@/rules/rules';
import { MODEL } from '@/services/ai.types';
import { searchPlaces } from '@/services/placeSearch';
import { refreshStops } from '@/services/refresh';
import { loadRoads, roadLookup } from '@/services/roads';
import { checkRules } from '@/services/rulesUpdate';
import { mapStyle } from '@/map/mapStyle';

const log = (...a: unknown[]) => console.log('LIVE', ...a);
const tryIt = async (name: string, work: () => Promise<unknown>) => {
  const t = Date.now();
  try { log(name, JSON.stringify(await work()), `${Date.now() - t}ms`); }
  catch (e) { log(name, 'ERROR', String(e), `${Date.now() - t}ms`); }
};
(async () => {
  for (const p of [...rules.branches, ...rules.areas]) {
    await tryIt(`place ${p.name}`, async () => {
      const f = await searchPlaces(p.name);
      return f.slice(0, 3).map((x) => [x.name, +distanceKm(x.at, p).toFixed(2), x.at.lat, x.at.lng, !!x.hours, x.phone]);
    });
  }
  for (const q of ['SM Megamall', 'SM North EDSA', 'Mercury Drug Cubao', 'Jollibee Quiapo', 'BDO Ayala', 'Quiapo Church', 'Robinsons Galleria', 'NBI Clearance Center Manila', 'SSS Diliman', 'Philippine Statistics Authority', 'DFA Aseana', 'DFA Consular Office', 'Baguio Cathedral', 'NAIA Terminal 3', 'Luneta', 'Mang Inasal Marikina', 'zzqqxx'])
    await tryIt(`search ${q}`, async () => (await searchPlaces(q)).slice(0, 3).map((x) => [x.name, x.at.lat, x.at.lng, x.hours ? 'hours' : 'no hours', x.phone]));
  const [a, b, c, d] = ['Cubao, Quezon City', 'Quiapo, Manila', 'Ayala, Makati', 'Alabang, Muntinlupa'].map((n) => rules.areas.find((x) => x.name === n)!);
  const pts = [a, b, c, d].map((x) => ({ lat: x!.lat, lng: x!.lng }));
  for (const ride of [{ type: 'car', plateEnd: null }, { type: 'motor', cc: 155, plateEnd: null }, { type: 'motor', cc: 650, plateEnd: null }] as never[])
    await tryIt(`roads ${JSON.stringify(ride)}`, async () => {
      const ok = await loadRoads(pts, ride, rules);
      const look = roadLookup(ride, rules);
      return { ok, minutesFromCubao: pts.slice(1).map((p) => look(pts[0]!, p)) };
    });
  await tryIt('rules on main', async () => { const r = await checkRules(rules); return { state: r.state }; });
  await tryIt('rules on the branch', async () => {
    const r = await checkRules({ ...rules, revision: 0 }, ((u: string, o: object) => fetch(u.replace('/main/', '/no-hardcoded-values/'), o)) as typeof fetch);
    return { state: r.state };
  });
  await tryIt('model file', async () => {
    const list = (await (await fetch(`https://huggingface.co/api/models/${MODEL.repo}/tree/main`)).json()) as { path: string; size: number; lfs?: { oid: string } }[];
    const f = list.find((x) => x.path === MODEL.file);
    return { size: f?.size, sameAsPinned: f?.lfs?.oid === MODEL.sha256 };
  });
  await tryIt('map tiles', async () => {
    const src = (mapStyle.sources.map as { url: string }).url;
    const tj = (await (await fetch(src)).json()) as { tiles: string[]; vector_layers: { id: string }[] };
    const z = 14, n = 2 ** z, r = (14.5995 * Math.PI) / 180;
    const x = Math.floor(((120.9842 + 180) / 360) * n), y = Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n);
    const tile = await fetch(tj.tiles[0]!.replace('{z}', `${z}`).replace('{x}', `${x}`).replace('{y}', `${y}`));
    const used = new Set(mapStyle.layers.map((l) => (l as { 'source-layer'?: string })['source-layer']).filter(Boolean));
    const has = new Set(tj.vector_layers.map((l) => l.id));
    const fonts = [...new Set(mapStyle.layers.flatMap((l) => JSON.stringify(l).match(/"text-font":\["([^"]+)"/)?.[1] ?? []))];
    const glyphs = await Promise.all(fonts.map(async (f) => [f, (await fetch(mapStyle.glyphs!.replace('{fontstack}', encodeURIComponent(f)).replace('{range}', '0-255'))).status]));
    return { tile: tile.status, bytes: (await tile.arrayBuffer()).byteLength, missingLayers: [...used].filter((u) => !has.has(u!)), glyphs };
  });
})();
