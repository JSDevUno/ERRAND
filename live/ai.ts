import { acceptErrands, acceptExplanation, errandsJsonSchema, explainPrompt, readPrompt } from '@/language/aiPrompt';
import { readErrands } from '@/language/reader';
import { bundledRules as rules } from '@/rules/rules';

/** What a person means by each sentence: kind ids in any order. */
const CASES: [string, string[], Record<string, unknown>?][] = [
  ['DFA ng 2 PM, tapos parcel, tapos kain', ['dfa', 'parcel', 'meal']],
  ['Bukas, botika tapos grocery', ['pharmacy', 'grocery'], { dayOffset: 1 }],
  ['Kailangan ko magbayad ng kuryente at tubig tapos sunduin si Ana sa school ng 4 PM', ['bills', 'pickup']],
  ['Magpapagupit muna ako bago magsimba ng 5 PM, kung kaya kape', ['haircut', 'church', 'cafe']],
  ['May date kami ng jowa ko, sine tapos dinner', ['cinema', 'meal']],
  ['Ipapaayos ko yung sirang phone tapos withdraw ng pera sa bangko', ['repair', 'bank']],
  ['punta ako ng palengke bibili ng isda tapos gym 6am uwi bago mag 12', ['market', 'gym']],
  ['Papa-check up si mama sa doctor ng 9 AM, bili ng gamot pagkatapos', ['hospital', 'pharmacy']],
  ['Kukuha ako ng NBI at barangay clearance, 500 lang budget ko', ['nbi', 'barangay'], { budget: 500 }],
  ['I need to renew my passport tomorrow at 10 and drop by the mall', ['dfa', 'mall']],
  ['Magpapa-load lang tapos tambay sa park', ['park']],
  ['Laba sa laundry shop, habang naghihintay kain muna', ['laundry', 'meal']],
];
const ask = async (system: string, user: string, schema?: object) => {
  const r = await fetch('http://127.0.0.1:8080/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature: 0, max_tokens: schema ? 600 : 120, chat_template_kwargs: { enable_thinking: false }, ...(schema ? { response_format: { type: 'json_schema', json_schema: { name: 'e', strict: true, schema } } } : {}) }) });
  const j = (await r.json()) as { choices?: { message: { content: string } }[]; error?: unknown };
  if (!j.choices) console.log('AI ERROR', JSON.stringify(j).slice(0, 400));
  return j.choices?.[0]?.message.content ?? '';
};
const kinds = (e: { errands: { kind: string }[] }) => e.errands.map((x) => x.kind);
const same = (a: string[], b: string[]) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
(async () => {
  console.log('AI kinds', rules.kinds.map((k) => k.id).join(' '));
  let quickOk = 0, aiOk = 0;
  for (const [text, want] of CASES) {
    const quick = readErrands(text, rules);
    const t = Date.now();
    const raw = await ask(readPrompt(rules), text, errandsJsonSchema(rules));
    const got = acceptErrands(raw, quick, rules);
    const q = same(kinds(quick), want), a = same(kinds(got), want);
    quickOk += +q; aiOk += +a;
    console.log(`AI "${text}" want=${want} quick=${q ? 'OK' : kinds(quick)} ai=${a ? 'OK' : kinds(got)} ${got === quick ? 'FELLBACK' : ''} ${Date.now() - t}ms raw=${raw.slice(0, 420).replace(/\s+/g, ' ')}`);
  }
  console.log(`AI SCORE quick ${quickOk}/${CASES.length}, ai ${aiOk}/${CASES.length}`);
  for (const lang of ['fil', 'en'] as const) {
    const facts = 'Nauna ang ATM dahil kailangan ang Cash sa PSA. 9:30 AM ang alis. DFA 2:00 PM.';
    const raw = await ask(explainPrompt(lang), facts);
    console.log('AI explain', lang, JSON.stringify(raw), '=>', acceptExplanation(raw, facts) ? 'accepted' : 'rejected');
  }
})();
