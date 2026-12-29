import type { BaseRules } from '@/rules/schema';
import type { Errand, Errands } from './errands';
import { normalise, readErrands } from './reader';

/** Limits the AI to this exact JSON shape while it writes. */
export const errandsJsonSchema = (rules: BaseRules) => ({
  type: 'object',
  additionalProperties: false,
  required: ['errands'],
  properties: {
    errands: {
      type: 'array',
      maxItems: 10,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['words', 'kind'],
        properties: {
          words: { type: 'string', maxLength: 60 },
          kind: { type: 'string', enum: rules.kinds.map((kind) => kind.id) },
        },
      },
    },
  },
});

export const readPrompt = (
  rules: BaseRules,
): string => `You find errands in a Filipino, English, or Taglish sentence and answer in JSON.
- List every place or errand the person will go to, once each, in order.
- "words" is copied exactly from the sentence.
- "kind" is the closest kind. Use "other" when none fits.
- Never add an errand the person did not say.
Kinds: ${rules.kinds.map((kind) => `${kind.id} (${kind.name.en})`).join(', ')}.
${rules.examples.map(({ text, errands }) => `Example: "${text}"\n${JSON.stringify({ errands })}`).join('\n')}`;

const LONGEST_TITLE = 40;

/**
 * The AI may only add stops that the rule-based reading missed, and only when it
 * points to the user's own words. It never changes times, requirements, budget,
 * or what the user already has: in tests it often got those wrong.
 */
export function acceptErrands(
  answer: string,
  text: string,
  known: Errands,
  rules: BaseRules,
): Errands {
  const sentence = normalise(text);
  const added: Errand[] = [];
  for (const { words, kind } of parse(answer)) {
    const quote = normalise(words);
    const isNew = ![...known.errands, ...added].some((errand) => errand.kind === kind);
    const isQuoted = quote.length >= 3 && sentence.includes(quote);
    const isRead = readErrands(quote, rules).errands.length > 0;
    if (!isNew || !isQuoted || isRead || !rules.kinds.some(({ id }) => id === kind)) continue;
    const title = quote.length <= LONGEST_TITLE ? quote : quote.slice(0, LONGEST_TITLE).trim();
    added.push({
      kind,
      title: title.charAt(0).toUpperCase() + title.slice(1),
      at: null,
      must: true,
    });
  }
  return added.length > 0 ? { ...known, errands: [...known.errands, ...added] } : known;
}

function parse(answer: string): { words: string; kind: string }[] {
  try {
    const { errands } = JSON.parse(answer) as { errands?: unknown };
    if (!Array.isArray(errands)) return [];
    return errands.filter(
      (item): item is { words: string; kind: string } =>
        typeof item?.words === 'string' && typeof item?.kind === 'string',
    );
  } catch {
    return [];
  }
}
