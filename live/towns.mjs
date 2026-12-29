import { readFileSync, readdirSync, statSync } from 'node:fs';
const all = readdirSync('out/tiles').flatMap((f) => JSON.parse(readFileSync('out/tiles/' + f)));
let size = 0, big = ['', 0]; for (const f of readdirSync('out/tiles')) { const s = statSync('out/tiles/' + f).size; size += s; if (s > big[1]) big = [f, s]; }
const count = {}; for (const p of all) count[p[1]] = (count[p[1]] ?? 0) + 1;
console.log('TW size', size, 'biggest', big, JSON.stringify(count), 'known', all.filter((p) => p[4] === 2).length);
const km = (a, b, c, d) => Math.hypot((a - c) * 111, (b - d) * 107);
for (const q of ['Tagaytay', 'Baguio', 'Manila', 'Cebu City', 'Davao City', 'Vigan', 'Sagada', 'Batangas', 'San Jose', 'Santa Maria', 'Boracay', 'Siargao', 'Basco', 'Luna', 'El Nido', 'Bulalacao', 'Kiangan', 'Tagatay', 'Burnham Park', 'Intramuros', 'zzqq']) {
  for (const extra of ['&featureType=settlement', '']) {
    await new Promise((r) => setTimeout(r, 1200));
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=10&addressdetails=1&countrycodes=ph${extra}&q=${encodeURIComponent(q)}`, { headers: { 'User-Agent': 'E-Lakad/1.1 (https://github.com/JSDevUno/ERRAND)' } });
    const j = await r.json();
    console.log('TW', q, extra ? 'towns' : 'any', j.length, JSON.stringify(j.slice(0, 7).map((x) => [x.name, x.addresstype, x.type, x.address?.state ?? x.address?.province, x.address?.region, +(+x.importance).toFixed(2), x.boundingbox.map((b) => +(+b).toFixed(2)).join('/')])));
    if (j[0] && extra) { const near = all.filter((p) => km(p[2], p[3], +j[0].lat, +j[0].lon) < 12); console.log('TW   near', near.length, near.filter((p) => !/food|cafe/.test(p[1])).sort((a, b) => b[4] - a[4]).slice(0, 14).map((p) => p[0] + ':' + p[1] + p[4]).join(' | ')); }
  }
}
