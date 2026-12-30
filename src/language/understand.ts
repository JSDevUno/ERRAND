import { z } from 'zod';

import { type BaseRules, OTHER } from '@/rules/schema';
import type { Errand, Errands } from './errands';
import { normalise, readDetails } from './reader';

/**
 * The AI on the phone says what a sentence means. Nothing here lists words: the
 * model knows Filipino and English, and only gets the choices the app can act on.
 * Clock times, days, and amounts are read by plain grammar, which is exact.
 */

const LONGEST_NAME = 40;
const RIDES = ['commute', 'motor', 'car'] as const;
const NO_RIDE = 'not said';

/** Limits the AI to this exact JSON shape while it writes. */
export const answerJsonSchema = (rules: BaseRules) => ({
  type: 'object',
  additionalProperties: false,
  required: ['errands', 'explore', 'has', 'ride'],
  properties: {
    errands: {
      type: 'array',
      maxItems: 10,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['words', 'kind', 'name'],
        properties: {
          words: { type: 'string', maxLength: 60 },
          kind: { type: 'string', enum: rules.kinds.map((kind) => kind.id) },
          name: { type: 'string', maxLength: LONGEST_NAME },
        },
      },
    },
    explore: {
      type: 'object',
      additionalProperties: false,
      required: ['place', 'likes'],
      properties: {
        place: { type: 'string', maxLength: 60 },
        likes: {
          type: 'array',
          maxItems: 5,
          items: { type: 'string', enum: rules.explore.interests.map(({ name }) => name.en) },
        },
      },
    },
    has: {
      type: 'array',
      maxItems: 5,
      items: { type: 'string', enum: rules.items.map(({ name }) => name.en) },
    },
    ride: { type: 'string', enum: [NO_RIDE, ...RIDES] },
  },
});

const answerSchema = z.object({
  errands: z.array(z.object({ words: z.string(), kind: z.string(), name: z.string() })),
  explore: z.object({ place: z.string(), likes: z.array(z.string()) }),
  has: z.array(z.string()),
  ride: z.string(),
});
type Answer = z.infer<typeof answerSchema>;

export function understandPrompt(rules: BaseRules): string {
  const kinds = rules.kinds.map(({ id, name, services }) => {
    const about = services.map((service) => service.name.en).join(', ');
    return `${id} (${name.en}, ${name.fil}${about ? `: ${about}` : ''})`;
  });
  const examples = rules.examples.map(
    ({ text, answer }) => `Example: "${text}"\n${JSON.stringify(answer)}`,
  );
  return `You read a Filipino, English, or Taglish sentence about where someone will go. Answer in JSON.
- "errands": each errand or stop, once, in order. "words" is copied exactly from the sentence. "kind" is the closest kind. Use "other" when none fits.
- "name": the name of the exact shop, place, or person, or which meal it is (${rules.meals.map((meal) => meal.name.fil).join(', ')}). Empty when not said.
- "explore": only when they want to look around or have a holiday somewhere. "place" is the town, province, or island. "likes" is what they want to find there. Those are not errands.
- "has": papers or things they say they already have. "ride": how they say they will travel.
- One stop for one errand: paying two bills is one stop, and an item and the office that gives it are one stop.
- A day, a time, a budget, going home, or how they travel is not an errand.
- Never add anything the person did not say. Leave "place" empty when they only have errands.
Kinds: ${kinds.join(', ')}.
${examples.join('\n')}`;
}

/** Null when the answer is not in the agreed shape. */
export function parseAnswer(answer: string): Answer | null {
  try {
    const result = answerSchema.safeParse(JSON.parse(answer));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

const compact = (text: string): string => normalise(text).replace(/[^\p{L}\p{N}' -]/gu, ' ');

/** Where these words are in the sentence. Null when the AI made them up. */
function placeOf(words: string, sentence: string): number | null {
  const quote = compact(words).trim();
  if (!quote) return null;
  const whole = sentence.indexOf(quote);
  if (whole >= 0) return whole;
  const starts = quote
    .split(/[ -]+/)
    .filter((word) => word.length > 2)
    .map((word) => sentence.indexOf(word))
    .filter((at) => at >= 0);
  return starts.length > 0 ? Math.min(...starts) : null;
}

/** Puts the AI's answer and the exact details together. */
export function toErrands(answer: Answer, text: string, rules: BaseRules): Errands {
  const details = readDetails(text);
  const clean = normalise(text);
  const sentence = compact(text);
  const found = answer.errands.flatMap(({ words, kind, name }): (Errand & { from: number })[] => {
    const from = placeOf(words, sentence);
    const isMeal = rules.kinds.find((other) => other.id === kind)?.isMeal;
    if (from === null || !rules.kinds.some((other) => other.id === kind)) return [];
    const meal = isMeal && rules.meals.find((other) => Object.values(other.name).includes(name));
    const isSaid = name.trim() !== '' && placeOf(name, sentence) !== null;
    const title = meal
      ? meal.name.fil
      : isSaid
        ? name.trim()
        : kind === OTHER
          ? words.trim().slice(0, LONGEST_NAME).trim()
          : null;
    return [
      {
        kind,
        title: title && title.charAt(0).toUpperCase() + title.slice(1),
        at: null,
        must: !details.optionalAt.some((range) => from >= range.from && from < range.to),
        service: null,
        from,
      },
    ];
  });
  const errands = mergeRepeats(found);
  for (const time of details.times) {
    const nearest = [...errands]
      .filter((errand) => errand.at === null)
      .sort((a, b) => Math.abs(a.from - time.from) - Math.abs(b.from - time.from))
      .find((errand) => inSamePart(errand.from, time.from, clean));
    if (nearest) nearest.at = time.at;
  }

  const place = answer.explore.place.trim();
  const isPlaceSaid = place !== '' && placeOf(place, sentence) !== null;
  return {
    errands: errands.map(({ from: _from, ...errand }) => errand),
    has: rules.items.filter(({ name }) => answer.has.includes(name.en)).map(({ id }) => id),
    dayOffset: details.dayOffset,
    weekday: details.weekday,
    departAt: details.departAt,
    returnBy: details.returnBy,
    budget: details.budget,
    ride: RIDES.find((ride) => ride === answer.ride) ?? null,
    explore: isPlaceSaid
      ? {
          place: place.slice(0, 60),
          interests: rules.explore.interests
            .filter(({ name }) => answer.explore.likes.includes(name.en))
            .map(({ id }) => id),
        }
      : null,
  };
}

/** A time belongs to an errand only when no sentence ends between them. */
const inSamePart = (a: number, b: number, sentence: string): boolean =>
  !/[.;\n]/.test(sentence.slice(Math.min(a, b), Math.max(a, b)));

/** "Kukuha ng passport sa DFA" names one errand twice. Two names mean two places. */
function mergeRepeats<T extends Errand>(errands: readonly T[]): T[] {
  const merged: T[] = [];
  for (const errand of errands) {
    const same = merged.find(
      (other) =>
        other.kind === errand.kind &&
        (other.title === errand.title || !other.title || !errand.title),
    );
    if (!same) merged.push({ ...errand });
    else {
      same.title ??= errand.title;
      same.must ||= errand.must;
    }
  }
  return merged;
}
