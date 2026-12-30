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

/** What a sentence can be about. Deciding this first keeps the rest consistent. */
const ABOUT = { errands: 'errands', explore: 'explore', both: 'both', nothing: 'nothing' } as const;

const quoted = (text: string): string => JSON.stringify(JSON.stringify(text));
const oneOf = (texts: readonly string[]): string => texts.map(quoted).join(' | ');
/** Joins exact text and rule names into one line of the grammar. */
const line = (...parts: readonly string[]): string => parts.join(' ');
const exact = (text: string): string => JSON.stringify(text);

/**
 * Limits the AI to this exact shape while it writes, with no spaces and nothing
 * empty to fill in. Fewer letters to write is what makes it fast on a phone.
 */
export function answerGrammar(rules: BaseRules): string {
  const errands = line(exact('"errands":['), 'errand', '("," errand){0,9}', exact(']'));
  const explore = line(
    exact('"explore":{"place":'),
    'text',
    exact(',"likes":['),
    '(like ("," like){0,4})?',
    exact(']}'),
  );
  const about = (value: string): string => exact(`{"about":"${value}"`);
  return [
    `root ::= (${line(about(ABOUT.errands), exact(','), 'errands')} | ${line(about(ABOUT.explore), exact(','), 'explore')} | ${line(about(ABOUT.both), exact(','), 'errands', exact(','), 'explore')} | ${about(ABOUT.nothing)}) ${exact(',"has":[')} (item ("," item){0,4})? ${exact('],"ride":')} ride ${exact('}')}`,
    `errands ::= ${errands}`,
    `explore ::= ${explore}`,
    `errand ::= ${line(exact('{"words":'), 'text', exact(',"kind":'), 'kind', exact(',"name":'), 'text', exact('}'))}`,
    `kind ::= ${oneOf(rules.kinds.map(({ id }) => id))}`,
    `like ::= ${oneOf(rules.explore.interests.map(({ name }) => name.en))}`,
    `item ::= ${oneOf(rules.items.map(({ name }) => name.en))}`,
    `ride ::= ${oneOf([NO_RIDE, ...RIDES])}`,
    String.raw`text ::= "\"" [^"\\\x00-\x1F]{0,60} "\""`,
  ].join('\n');
}

const answerSchema = z.object({
  errands: z.array(z.object({ words: z.string(), kind: z.string(), name: z.string() })).default([]),
  explore: z
    .object({ place: z.string(), likes: z.array(z.string()) })
    .default({ place: '', likes: [] }),
  has: z.array(z.string()),
  ride: z.string(),
});
type Answer = z.infer<typeof answerSchema>;

/** "natural/hot_spring" on the map is "hot spring" to a reader. */
const readable = (preset: string): string => (preset.split('/').pop() ?? '').replace(/_/g, ' ');

export function understandPrompt(rules: BaseRules): string {
  const kinds = rules.kinds.map(({ id, name, services }) => {
    const about = services.map((service) => service.name.en).join(', ');
    return `${id} (${name.en}, ${name.fil}${about ? `: ${about}` : ''})`;
  });
  const likes = rules.explore.interests.map(
    ({ name, presets, ifKnown }) =>
      `${name.en} (${[...new Set([...presets, ...ifKnown].map(readable))].join(', ')})`,
  );
  const examples = rules.examples.map(
    ({ text, answer }) => `Example: "${text}"\n${JSON.stringify(answer)}`,
  );
  return `You read a Filipino, English, or Taglish sentence about where someone will go. Answer in JSON.
- "about": "errands" for things to do or places to stop at, "explore" when they want to look around or have a holiday in a town, province, or island, "both", or "nothing" when they are not going anywhere.
- "errands": each errand or stop, once, in order. "words" is copied exactly from the sentence. "kind" is the closest kind. Use "other" when none fits.
- "name": the name of the exact shop, place, or person, or which meal it is (${rules.meals.map((meal) => meal.name.fil).join(', ')}). Empty when not said.
- "explore": "place" is the town, province, or island. "likes" is what they want to find there. Those are not errands.
- "has": papers or things they say they already have. "ride": how they say they will travel.
- One stop for one errand: paying two bills is one stop, and an item and the office that gives it are one stop.
- A day, a time, a budget, going home, or how they travel is not an errand.
- Never add anything the person did not say.
Kinds: ${kinds.join(', ')}.
Likes: ${likes.join(', ')}.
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
    const known = rules.kinds.find((other) => other.id === kind);
    if (from === null || !known) return [];
    const meal =
      known.isMeal && rules.meals.find((other) => Object.values(other.name).includes(name));
    // Offices and shops where any branch will do are called by what they are.
    const canHaveName = !known.isOffice && !known.isNearby;
    const isSaid = canHaveName && name.trim() !== '' && placeOf(name, sentence) !== null;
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
  giveTimes(errands, details.times, clean);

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

/**
 * Gives each time to the errand it was said with. Pairs in the same part of the
 * sentence go first, so
 * "meeting ng 10, lunch ng 12" cannot mix them up. A sentence end keeps them apart.
 */
function giveTimes(
  errands: (Errand & { from: number })[],
  times: readonly { at: number; from: number }[],
  sentence: string,
): void {
  const between = (a: number, b: number): string => sentence.slice(Math.min(a, b), Math.max(a, b));
  const pairs = times.flatMap((time) =>
    errands
      .filter((errand) => !/[.;\n]/.test(between(errand.from, time.from)))
      .map((errand) => ({
        time,
        errand,
        isApart: /,| (?:tapos|then) /.test(between(errand.from, time.from)),
        gap: Math.abs(errand.from - time.from),
      })),
  );
  const used = new Set<object>();
  pairs.sort((a, b) => Number(a.isApart) - Number(b.isApart) || a.gap - b.gap);
  for (const { time, errand } of pairs) {
    if (errand.at !== null || used.has(time)) continue;
    errand.at = time.at;
    used.add(time);
  }
}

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
