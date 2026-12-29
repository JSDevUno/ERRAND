import { acceptErrands, errandsJsonSchema, readPrompt } from '@/language/aiPrompt';
import { readErrands } from '@/language/reader';
import { bundledRules as rules } from '@/rules/rules';

/** Sentences and the stops a person means. Alternatives are split by "|". */
const CASES: [string, string[]][] = [
  ['DFA ng 2 PM, tapos parcel, tapos kain', ['dfa', 'parcel', 'meal']],
  ['Bukas, botika tapos grocery', ['pharmacy', 'grocery']],
  ['Kailangan ko magbayad ng kuryente at tubig tapos sunduin si Ana sa school ng 4 PM', ['bills', 'school']],
  ['Magpapagupit muna ako bago magsimba ng 5 PM, kung kaya kape', ['haircut', 'church', 'coffee']],
  ['May date kami ng jowa ko, sine tapos dinner', ['mall', 'meal']],
  ['Kukuha ako ng NBI at barangay clearance, 500 lang budget ko', ['nbi', 'barangay']],
  ['I need to renew my passport tomorrow at 10 and drop by the mall', ['dfa', 'mall']],
  ['Dadalhin ko ang aso sa vet tapos bibili ng dog food', ['other|hospital', 'grocery|mall|other|market']],
  ['Magpapa-tattoo ako tapos inom kasama ang barkada', ['other|haircut', 'other|meal|friend|coffee']],
  ['Mamamasyal kami sa museum tapos meryenda', ['sights|park', 'meal|coffee']],
  ['Maghahatid ng pagkain kay lola bago pumasok sa opisina', ['friend', 'work']],
  ['Bibili ako ng sapatos tapos magpapa-xerox', ['mall|market', 'other|bills|mall']],
  ['Lalangoy sa beach buong umaga, seafood lunch pagkatapos', ['sights|park|other', 'meal']],
  ['Sasagot ako ng job interview sa Makati ng 10 AM, tapos bili ng damit', ['work|other', 'mall|market']],
  ['Papasukat ako ng salamin sa mata at magpapabunot ng ngipin', ['other|hospital|mall', 'dentist']],
  ['Maglalaro kami ng basketball sa covered court, tapos ligo sa bahay', ['gym|park|other']],
];
const fits = (got: string[], want: string[]) => {
  const left = [...want];
  let extra = 0;
  for (const kind of got) {
    const at = left.findIndex((w) => w.split('|').includes(kind));
    if (at < 0) extra += 1; else left.splice(at, 1);
  }
  return { missed: left.length, extra };
};
const ask = async (system: string, user: string, schema?: object) => {
  const r = await fetch('http://127.0.0.1:8080/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature: 0, max_tokens: 400, chat_template_kwargs: { enable_thinking: false }, ...(schema ? { response_format: { type: 'json_schema', json_schema: { name: 'e', strict: true, schema } } } : {}) }) });
  const j = (await r.json()) as { choices?: { message: { content: string } }[]; error?: unknown };
  if (!j.choices) console.log('AI ERROR', JSON.stringify(j).slice(0, 400));
  return j.choices?.[0]?.message.content ?? '';
};
const kinds = (e: { errands: { kind: string }[] }) => e.errands.map((x) => x.kind);
(async () => {
  const sum = { quick: { missed: 0, extra: 0 }, ai: { missed: 0, extra: 0 } };
  let wait = 0;
  for (const [text, want] of CASES) {
    const quick = readErrands(text, rules);
    const t = Date.now();
    const raw = await ask(readPrompt(rules), text, errandsJsonSchema(rules));
    wait += Date.now() - t;
    const got = acceptErrands(raw, text, quick, rules);
    const q = fits(kinds(quick), want), a = fits(kinds(got), want);
    sum.quick.missed += q.missed; sum.quick.extra += q.extra; sum.ai.missed += a.missed; sum.ai.extra += a.extra;
    console.log(`AI "${text}" quick=${kinds(quick)} ai=${got.errands.map((e) => e.kind + (e.title ? `(${e.title})` : ''))} raw=${raw.replace(/\s+/g, ' ').slice(0, 330)}`);
  }
  console.log(`AI SCORE ${process.argv[2]} of ${CASES.reduce((n, c) => n + c[1].length, 0)} stops: ${JSON.stringify(sum)} average ${Math.round(wait / CASES.length)}ms`);
})();
