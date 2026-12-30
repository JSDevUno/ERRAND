import type { z } from 'zod';

import { type answerSchema, type BaseRules, OTHER } from '@/rules/schema';
import type { Errand, Errands } from './errands';
import { normalise, readDetails } from './reader';

/**
 * The AI on the phone says what a sentence means. Nothing here lists words: the
 * model knows Filipino and English, and only gets the choices the app can act on.
 * Clock times, days, and amounts are read by plain grammar, which is exact.
 */

const LONGEST_NAME = 40;
const RIDES = ['commute', 'motor', 'car'] as const;

/** What a sentence can be about. Deciding this first keeps the rest consistent. */
const ABOUT = { errands: 'errands', explore: 'explore', both: 'both', nothing: 'nothing' } as const;
/** Starts of the lines that are not an errand. An errand starts with its kind. */
const PLACE = 'explore';
const HAS = 'has';
const RIDE = 'ride';

export type Answer = z.infer<typeof answerSchema>;

const quoted = (text: string): string => JSON.stringify(text);
const oneOf = (texts: readonly string[]): string => texts.map(quoted).join(' | ');

/**
 * Limits the AI to this exact shape while it writes. One short line for each thing
 * said, and nothing for what was not said: a phone needs time for every letter.
 */
export function answerGrammar(rules: BaseRules): string {
  return [
    `root ::= (${quoted(ABOUT.errands)} errand+ | ${quoted(ABOUT.explore)} place | ${quoted(ABOUT.both)} errand+ place | ${quoted(ABOUT.nothing)}) item{0,5} ride?`,
    String.raw`errand ::= "\n" kind ": " text (" = " text)?`,
    String.raw`place ::= "\n${PLACE}: " text (" = " like (", " like){0,4})?`,
    String.raw`item ::= "\n${HAS}: " (${oneOf(rules.items.map(({ name }) => name.en))})`,
    String.raw`ride ::= "\n${RIDE}: " (${oneOf(RIDES)})`,
    `kind ::= ${oneOf(rules.kinds.map(({ id }) => id))}`,
    `like ::= ${oneOf(rules.explore.interests.map(({ name }) => name.en))}`,
    String.raw`text ::= [^=\n]{1,60}`,
  ].join('\n');
}

/** The lines the AI should write for an answer. */
export function writeAnswer({ errands, explore, has, ride }: Answer): string {
  const about = explore.place
    ? errands.length > 0
      ? ABOUT.both
      : ABOUT.explore
    : errands.length > 0
      ? ABOUT.errands
      : ABOUT.nothing;
  const line = (start: string, words: string, more: string): string =>
    `${start}: ${words}${more ? ` = ${more}` : ''}`;
  return [
    about,
    ...errands.map(({ kind, words, name }) => line(kind, words, name)),
    ...(explore.place ? [line(PLACE, explore.place, explore.likes.join(', '))] : []),
    ...has.map((item) => line(HAS, item, '')),
    ...(RIDES.some((known) => known === ride) ? [line(RIDE, ride, '')] : []),
  ].join('\n');
}

/** Null when the answer is not in the agreed shape. */
export function parseAnswer(text: string): Answer | null {
  const [about = '', ...lines] = text.trim().split('\n');
  if (!Object.values<string>(ABOUT).includes(about)) return null;
  const answer: Answer = { errands: [], explore: { place: '', likes: [] }, has: [], ride: '' };
  for (const line of lines) {
    const match = /^([^:]+): ([^=]*[^= ])(?: = (.*))?$/.exec(line.trim());
    if (!match) continue;
    const [, start = '', words = '', more = ''] = match;
    if (start === PLACE) answer.explore = { place: words, likes: more.split(', ').filter(Boolean) };
    else if (start === HAS) answer.has.push(words);
    else if (start === RIDE) answer.ride = words;
    else answer.errands.push({ kind: start, words, name: more });
  }
  return answer;
}

/** "natural/hot_spring" on the map is "hot spring" to a reader. */
const readable = (preset: string): string => (preset.split('/').pop() ?? '').replace(/_/g, ' ');
const unique = (texts: readonly string[]): string[] => [...new Set(texts)];

/**
 * The phone reads this once and keeps it, so it stays the same for every sentence.
 */
export function understandPrompt(rules: BaseRules): string {
  const kinds = rules.kinds.map(({ id, name, services }) => {
    const about = unique([name.en, name.fil, ...services.map((service) => service.name.en)]);
    return `${id} (${about.join(', ')})`;
  });
  const likes = rules.explore.interests.map(
    ({ name, presets, ifKnown }) =>
      `${name.en} (${unique([...presets, ...ifKnown].map(readable)).join(', ')})`,
  );
  const examples = rules.examples.map(({ text, answer }) => `"${text}"\n${writeAnswer(answer)}`);
  return `You read a Filipino, English, or Taglish sentence about where someone will go. Answer in short lines.
First line: "${ABOUT.errands}" for things to do or places to stop at, "${ABOUT.explore}" when they want to look around or have a holiday in a town, province, or island, "${ABOUT.both}", or "${ABOUT.nothing}" when they are not going anywhere.
Then one line for each errand or stop, once, in order: the closest kind, then words copied exactly from the sentence. Use "${OTHER}" when no kind fits. Add "= name" only for the name of an exact shop, place, or person, or which meal it is (${rules.meals.map((meal) => meal.name.fil).join(', ')}).
"${PLACE}: " the town, province, or island, then "= " what they want to find there. Those are not errands.
"${HAS}: " a paper or thing they say they already have. "${RIDE}: " how they say they will travel.
One stop for one errand: paying two bills is one stop, and an item and the office that gives it are one stop.
A day, a time, a budget, going home, or how they travel is not an errand.
Never add anything the person did not say.
Kinds: ${kinds.join(', ')}.
Likes: ${likes.join(', ')}.
Examples:
${examples.join('\n\n')}`;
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
