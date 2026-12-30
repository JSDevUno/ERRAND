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

/** The whole answer when the person is not going anywhere. */
const NOTHING = 'nothing';
/** What a line can be, other than a kind of errand. */
const PLACE = 'explore';
const HAS = 'has';
const RIDE = 'ride';
const SPECIAL: ReadonlySet<string> = new Set([PLACE, HAS, RIDE, NOTHING]);

/** One thing said. `words` is copied from the sentence, which proves it was said. */
interface Line {
  words: string;
  kind: string;
  more: readonly string[];
}
export type Answer = readonly Line[];

/**
 * Keeps the AI to short lines: "kind: words = more". It is not kept to the known
 * choices, because it would then be pushed into a wrong one that starts the same.
 */
export const ANSWER_GRAMMAR = String.raw`root ::= line ("\n" line){0,11} | "${NOTHING}"
line ::= [a-z-]{1,24} ": " text (" = " text)?
text ::= [^=\n]{1,60}`;

/** Null when the answer is not in the agreed shape. */
export function parseAnswer(text: string): Answer | null {
  const answer = text.trim();
  if (answer === NOTHING) return [];
  const lines = answer.split('\n').flatMap((line) => {
    const start = line.indexOf(': ');
    const kind = line.slice(0, Math.max(0, start)).trim();
    const [words = '', more = ''] = line.slice(start + 2).split(' = ');
    if (!kind || !words.trim()) return [];
    return [{ words: words.trim(), kind, more: more.split(', ').filter(Boolean) }];
  });
  return lines.length > 0 ? lines : null;
}

/** Words of a name, without case or accents. */
const partsOf = (text: string): string[] =>
  normalise(text)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
/** "Waterfalls" and "waterfall" are one thing. In Filipino, "labas" is not "laba". */
const withoutPlural = (part: string): string => (part.length > 4 ? part.replace(/s$/, '') : part);
const isSame = (a: string, b: string): boolean => partsOf(a).join(' ') === partsOf(b).join(' ');

type Known = BaseRules['kinds'][number];

/** The kind with exactly this name, such as "sa palengke". That beats a guess. */
function kindNamed(words: string, { kinds }: BaseRules): Known | undefined {
  const name = partsOf(words).filter((part, index) => index > 0 || part.length > 2);
  const wanted = name.join(' ');
  return kinds.find(
    (kind) => kind.id !== OTHER && (isSame(kind.name.en, wanted) || isSame(kind.name.fil, wanted)),
  );
}

/** The kind the AI meant. A kind the app does not know is still a stop. */
function kindFor(wanted: string, { kinds }: BaseRules): Known | undefined {
  return (
    kinds.find(({ id }) => id === wanted) ??
    kinds.find(({ name }) => isSame(name.en, wanted) || isSame(name.fil, wanted)) ??
    kinds.find(({ id }) => id === OTHER)
  );
}

/** Interests the AI named, or that have the thing it named, such as "Waterfalls". */
function interestsFor(wanted: readonly string[], { explore }: BaseRules): string[] {
  return explore.interests
    .filter(({ name, presets, ifKnown }) =>
      wanted.some((like) => {
        if (isSame(name.en, like) || isSame(name.fil, like)) return true;
        const parts = partsOf(like).map(withoutPlural);
        return [...presets, ...ifKnown].some((preset) => {
          const known = partsOf(readable(preset)).map(withoutPlural);
          return parts.length > 0 && parts.every((part) => known.includes(part));
        });
      }),
    )
    .map(({ id }) => id);
}

/** "natural/hot_spring" on the map is "hot spring" to a reader. */
const readable = (preset: string): string => (preset.split('/').pop() ?? '').replace(/_/g, ' ');
const unique = (texts: readonly string[]): string[] => [...new Set(texts)];

/** The phone reads this once and keeps it, so it stays the same for every sentence. */
export function understandPrompt(rules: BaseRules): string {
  const kinds = rules.kinds.map(({ id, name, services }) => {
    const about = unique([name.en, name.fil, ...services.map((service) => service.name.en)]);
    return `${id} (${about.join(', ')})`;
  });
  const likes = rules.explore.interests.map(
    ({ name, presets, ifKnown }) =>
      `${name.en} (${unique([...presets, ...ifKnown].map(readable)).join(', ')})`,
  );
  const examples = rules.examples.map(({ text, answer }) => `"${text}"\n${answer}`);
  return `You read a Filipino, English, or Taglish sentence about where someone will go. Answer in short lines.
One line for each errand or stop, once, in order: the closest kind, ": ", then words copied exactly from the sentence. Use "${OTHER}" when no kind fits. Add " = " and a name only for an exact shop, place, or person, or which meal it is (${rules.meals.map((meal) => meal.name.fil).join(', ')}).
"${PLACE}: " a town, province, or island where they want to look around or have a holiday, then " = " the closest Likes for what they want to find there. Those are not errands.
"${HAS}: " only when they say they already have a paper or thing: their words, then " = " which one.
"${RIDE}: " only when they say how they will travel: their words, then " = " which one.
One stop for one errand: paying two bills is one stop, and an item and the office that gives it are one stop.
A day, a time, a budget, going home, or how they travel is not an errand.
Never add anything the person did not say. Answer "${NOTHING}" only when they are not going anywhere.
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
  /** A date or a time is never a place. */
  const places = answer.filter(({ words, kind }) => kind === PLACE && !/\d/.test(words));
  /** More than one means exact spots, which are stops. */
  const [place, ...spots] = places.filter(({ words }) => placeOf(words, sentence) !== null);
  const lines = [
    ...answer.filter(({ kind }) => !SPECIAL.has(kind)),
    ...spots.map(({ words }) => ({ words, kind: OTHER, more: [words] })),
  ];
  const found = lines.flatMap(({ words, kind, more }): (Errand & { from: number })[] => {
    const known = kindNamed(words, rules) ?? kindFor(kind, rules);
    if (!known) return [];
    // The AI sometimes gives the name of the kind in place of the words. Without
    // either in the sentence, it made this up.
    const names = known.id === OTHER ? [] : Object.values(known.name);
    const from = [words, ...names].map((each) => placeOf(each, sentence)).find((at) => at !== null);
    if (from === undefined) return [];
    const name = more.join(' ');
    const meal =
      known.isMeal && rules.meals.find((other) => Object.values(other.name).includes(name));
    // Offices and shops where any branch will do are called by what they are.
    const canHaveName = !known.isOffice && !known.isNearby;
    const isSaid = canHaveName && name.trim() !== '' && placeOf(name, sentence) !== null;
    const title = meal
      ? meal.name.fil
      : isSaid
        ? name.trim()
        : known.id === OTHER
          ? words.trim().slice(0, LONGEST_NAME).trim()
          : null;
    return [
      {
        kind: known.id,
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

  const said = answer.filter(({ words }) => placeOf(words, sentence) !== null);
  const has = said.filter(({ kind }) => kind === HAS).flatMap(({ more }) => more);
  const ride = said.find(({ kind }) => kind === RIDE)?.more[0];
  return {
    errands: errands.map(({ from: _from, ...errand }) => errand),
    has: rules.items
      .filter(({ name }) => has.some((item) => isSame(item, name.en)))
      .map(({ id }) => id),
    dayOffset: details.dayOffset,
    weekday: details.weekday,
    departAt: details.departAt,
    returnBy: details.returnBy,
    budget: details.budget,
    ride: RIDES.find((known) => known === ride) ?? null,
    explore: place
      ? {
          place: place.words.slice(0, 60),
          interests: interestsFor(place.more, rules),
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
