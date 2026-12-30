import { answerJsonSchema, parseAnswer, toErrands, understandPrompt } from '@/language/understand';
import { bundledRules as rules } from '@/rules/rules';
(async () => {
  for (const text of ['Meeting ng 10, lunch ng 12', 'Kukuha ako ng passport, 2 PM ang appointment ko sa DFA. Dadaan din ako sa parcel, tapos kakain. Kung kaya, mag-grocery.', 'Papakabit ako ng braces', 'Tara Baler, surfing!', 'Magpapagawa ng kotse, magpapalaba', 'Pasyal tayo sa Siargao, gusto ko ng surfing at mura na kainan', 'Bukas, botika ng 10 AM tapos grocery']) {
    const r = await fetch('http://127.0.0.1:8080/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'system', content: understandPrompt(rules) }, { role: 'user', content: text }], temperature: 0, max_tokens: 400, chat_template_kwargs: { enable_thinking: false }, response_format: { type: 'json_schema', json_schema: { name: 'e', strict: true, schema: answerJsonSchema(rules) } } }) });
    const j = (await r.json()) as { choices: { message: { content: string } }[]; timings: object };
    console.log('RAW', text, '=>', j.choices[0]!.message.content.replace(/\s+/g, ' '), JSON.stringify(toErrands(parseAnswer(j.choices[0]!.message.content)!, text, rules).errands.map((e) => [e.kind, e.at])), JSON.stringify(j.timings));
  }
})();
