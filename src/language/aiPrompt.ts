import type { BaseRules } from '@/rules/schema';
import { errandsSchema, type Errands } from './errands';

/** Limits the AI to this exact JSON shape while it writes. */
export const errandsJsonSchema = (rules: BaseRules) => ({
  type: 'object',
  additionalProperties: false,
  required: ['errands', 'has', 'dayOffset', 'weekday', 'departAt', 'returnBy', 'budget', 'ride'],
  properties: {
    errands: {
      type: 'array',
      maxItems: 12,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['kind', 'title', 'at', 'must'],
        properties: {
          kind: { type: 'string', enum: rules.kinds.map((kind) => kind.id) },
          title: { type: ['string', 'null'] },
          at: { type: ['string', 'null'] },
          must: { type: 'boolean' },
        },
      },
    },
    has: { type: 'array', items: { type: 'string', enum: rules.items.map((item) => item.id) } },
    dayOffset: { type: ['integer', 'null'] },
    weekday: { type: ['integer', 'null'] },
    departAt: { type: ['string', 'null'] },
    returnBy: { type: ['string', 'null'] },
    budget: { type: ['number', 'null'] },
    ride: { type: ['string', 'null'], enum: ['commute', 'motor', 'car', null] },
  },
});

export const readPrompt = (
  rules: BaseRules,
): string => `You turn a Filipino, English, or Taglish sentence about errands into JSON.
Rules:
- List only errands the person said. Never add, guess, or advise.
- "at" is a fixed time the person gave for that errand, as 24-hour "HH:MM", else null.
- "must" is false only for errands said as optional, such as "kung kaya".
- "title" is a place name the person said that no kind covers, else null.
- "has" lists only items the person says they already have.
- dayOffset: 0 today, 1 tomorrow. weekday: 0 Sunday to 6 Saturday. Else null.
- departAt and returnBy are 24-hour "HH:MM" or null.
Kinds: ${rules.kinds.map((kind) => `${kind.id} (${kind.name.en})`).join(', ')}.`;

const TIME = /^([01]?\d|2[0-3]):([0-5]\d)$/;

function toMinute(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const match = TIME.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/**
 * Checks the AI's answer. The rule-based reading fills in errands the AI missed,
 * and is used alone when the answer cannot be trusted.
 */
export function acceptErrands(answer: string, fallback: Errands, rules: BaseRules): Errands {
  try {
    const raw = JSON.parse(answer) as Record<string, unknown>;
    const errands = Array.isArray(raw.errands) ? (raw.errands as Record<string, unknown>[]) : [];
    const parsed = errandsSchema.parse({
      ...raw,
      departAt: toMinute(raw.departAt),
      returnBy: toMinute(raw.returnBy),
      errands: errands.map((errand) => ({ ...errand, at: toMinute(errand.at) })),
    });
    const isKnown = parsed.errands.every(({ kind }) => rules.kinds.some((k) => k.id === kind));
    if (parsed.errands.length === 0 || !isKnown) return fallback;
    const missed = fallback.errands.filter(
      (errand) => !parsed.errands.some((other) => other.kind === errand.kind),
    );
    return {
      errands: [...parsed.errands, ...missed],
      has: [...new Set([...parsed.has, ...fallback.has])].filter((id) =>
        rules.items.some((item) => item.id === id),
      ),
      dayOffset: fallback.dayOffset ?? parsed.dayOffset,
      weekday: fallback.weekday ?? parsed.weekday,
      departAt: fallback.departAt ?? parsed.departAt,
      returnBy: fallback.returnBy ?? parsed.returnBy,
      budget: fallback.budget ?? parsed.budget,
      ride: fallback.ride ?? parsed.ride,
    };
  } catch {
    return fallback;
  }
}

export const explainPrompt = (language: 'fil' | 'en'): string =>
  `Rewrite the facts as one or two short, friendly ${language === 'fil' ? 'Taglish' : 'English'} sentences. ` +
  'Use only these facts. Do not add places, times, prices, or advice.';

/** Rejects an explanation that mentions a time or number the facts do not contain. */
export function acceptExplanation(answer: string, facts: string): string | null {
  const text = answer.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  if (text.length < 10 || text.length > 320) return null;
  const known = new Set(facts.match(/\d+/g));
  const isGrounded = (text.match(/\d+/g) ?? []).every((number) => known.has(number));
  return isGrounded ? text : null;
}
