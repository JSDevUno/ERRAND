import type { Errands } from '@/language/errands';
import { ANSWER_GRAMMAR, parseAnswer, toErrands, understandPrompt } from '@/language/understand';
import { bundledRules as rules } from '@/rules/rules';
import { type Case, EASY, FRESH, HARD, NEW, TRIPS } from './cases';
import { readErrands } from './old/reader';
import oldJson from './old/rules.json';
const oldRules = { ...oldJson, kinds: oldJson.kinds.map((k) => ({ services: [], ...k })) };
const SAME: Record<string, string[]> = { atm: ['bank'], friend: ['other'], sights: ['park'], work: ['other'] };
const judge = (e: Errands, [, stops, place, likes = []]: Case) => {
  const left = stops.filter((s) => !s.startsWith('?')), maybe = stops.filter((s) => s.startsWith('?')).map((s) => s.slice(1));
  let extra = 0;
  for (const { kind } of e.errands) {
    const ok = (w: string) => w.split('|').some((k) => k === kind || SAME[k]?.includes(kind));
    const i = left.findIndex(ok);
    if (i >= 0) left.splice(i, 1);
    else if (maybe.some(ok)) maybe.splice(maybe.findIndex(ok), 1);
    else extra += 1;
  }
  let missed = left.length;
  const got = e.explore?.place.toLowerCase() ?? '';
  if (place && !got.includes(place)) missed += 1;
  if (!place && got) { if (missed === 1 && stops.some((s) => /other|sights|park/.test(s))) missed = 0; else extra += 1; }
  for (const like of likes) if (!like.split('|').some((l) => e.explore?.interests.includes(l))) missed += 1;
  return { missed, extra };
};
const show = (e: Errands) => e.errands.map((x) => x.kind + (x.title ? `(${x.title})` : '') + (x.at === null ? '' : `@${Math.floor(x.at / 60)}:${x.at % 60}`) + (x.must ? '' : '?')).join(',') + (e.explore ? ` ->${e.explore.place}[${e.explore.interests}]` : '') + (e.ride ? ` ${e.ride}` : '') + (e.has.length ? ` has ${e.has}` : '');
let last = '';
const out: number[] = [];
const ask = async (text: string) => {
  const r = await fetch('http://127.0.0.1:8080/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'system', content: understandPrompt(rules) }, { role: 'user', content: text }], temperature: 0, max_tokens: 400, chat_template_kwargs: { enable_thinking: false }, grammar: ANSWER_GRAMMAR }) });
  const j = (await r.json()) as { timings?: Record<string, number>; choices?: { message: { content: string } }[] };
  out.push(j.timings?.predicted_n ?? 0);
  last = j.choices?.[0]?.message.content ?? '';
  const answer = parseAnswer(j.choices?.[0]?.message.content ?? '');
  if (!answer) console.log('EV bad answer', text, JSON.stringify(j).slice(0, 200));
  return toErrands(answer ?? [], text, rules);
};
(async () => {
  console.log('EV prompt letters', understandPrompt(rules).length);
  await ask('Kape');
  const waits: number[] = [];
  for (const [part, cases] of Object.entries({ FRESH, NEW, TRIPS, HARD, EASY })) {
    const sum = { ai: [0, 0, 0], old: [0, 0, 0] };
    for (const c of cases) {
      const t = Date.now(); const e = await ask(c[0]); waits.push(Date.now() - t);
      for (const [who, out] of [['ai', e], ['old', readErrands(c[0], oldRules as never) as Errands]] as const) {
        const { missed, extra } = judge(out, c);
        sum[who][0]! += Number(!missed && !extra); sum[who][1]! += missed; sum[who][2]! += extra;
        if (who === 'ai') console.log(`EV ${missed || extra ? 'x ' : 'ok'} ${c[0]} => ${show(out)}   RAW ${last.replace(/\n/g, ' | ')}`);
      }
    }
    console.log(`EV SCORE ${part} of ${cases.length}: ai right ${sum.ai[0]} missed ${sum.ai[1]} extra ${sum.ai[2]} | typed words right ${sum.old[0]} missed ${sum.old[1]} extra ${sum.old[2]}`);
  }
  console.log('EV words written, average', out.reduce((a, b) => a + b, 0) / out.length);
  waits.sort((a, b) => a - b); console.log('EV seconds', waits[waits.length >> 1]! / 1000, waits.at(-1)! / 1000);
})();
