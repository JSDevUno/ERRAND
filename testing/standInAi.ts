import { normalise } from '@/language/reader';
import { writeAnswer } from '@/language/understand';
import vocabulary from './words.json';
import { writeAnswer } from './writeAnswer';

/**
 * Stands in for the AI in tests, where a 2.7 GB model cannot run. It answers in the
 * same lines for the sentences the tests use. The app never contains this file.
 */

const word = (pattern: string): string => String.raw`(?<![\w-])(?:${pattern})(?!\w)`;
const anyOf = (words: readonly string[]): string =>
  [...words]
    .sort((a, b) => b.length - a.length)
    .map((text) =>
      normalise(text)
        .replace(/[.+?^${}()|[\]\\]/g, String.raw`\$&`)
        .replace(/[ -]+/g, '[ -]?')
        .replace(/\*/g, '[a-z]+'),
    )
    .join('|');

interface Found {
  id: string;
  words: string;
  from: number;
  to: number;
}

function find(text: string, groups: Readonly<Record<string, readonly string[]>>): Found[] {
  const found = Object.entries(groups).flatMap(([id, words]) =>
    [...text.matchAll(new RegExp(word(anyOf(words)), 'g'))].map((match) => ({
      id,
      words: match[0],
      from: match.index,
      to: match.index + match[0].length,
    })),
  );
  // The longest match wins, so "nbi clearance" is not also read as something shorter.
  found.sort((a, b) => b.to - b.from - (a.to - a.from) || a.from - b.from);
  const kept: Found[] = [];
  for (const item of found) {
    if (kept.every((other) => item.to <= other.from || item.from >= other.to)) kept.push(item);
  }
  return kept.sort((a, b) => a.from - b.from);
}

const RIDES = [
  ['commute', /(?<!\w)(?:mag.?)?(?:commute|jeep|bus)(?!\w)/],
  ['motor', /(?<!\w)(?:naka.?|mag.?)motor(?!\w)/],
  ['car', /(?<!\w)(?:naka.?|mag.?)kotse(?!\w)/],
] as const;

export function standInAnswer(sentence: string): string {
  let text = normalise(sentence).replace(/kung kaya/g, (match) => ' '.repeat(match.length));
  /** Copied from the sentence, as the AI is told to. */
  const asSaid = (name: string): string => {
    const at = sentence.toLowerCase().indexOf(name);
    return at < 0 ? name : sentence.slice(at, at + name.length);
  };
  const take = (match: RegExpExecArray | null): void => {
    if (!match) return;
    text =
      text.slice(0, match.index) +
      ' '.repeat(match[0].length) +
      text.slice(match.index + match[0].length);
  };
  const ride = RIDES.find(([, pattern]) => pattern.test(text));
  const rideMatch = ride ? ride[1].exec(text) : null;
  take(rideMatch);
  const has = Object.entries(vocabulary.items).flatMap(([name, words]) => {
    const match = new RegExp(`(?<!\\w)may (?:${anyOf(words)})`).exec(text);
    take(match);
    return match ? [{ words: match[0], item: name }] : [];
  });

  const area = new RegExp(
    String.raw`${word(anyOf(vocabulary.explore))}(?: sa| in)? (?<name>[a-z][\w]*(?: (?!sa|at|tapos)[\w]+)?)`,
  ).exec(text);
  const isStop = area && find(area.groups?.name ?? '', vocabulary.kinds).length > 0;
  const place = area && !isStop ? (area.groups?.name ?? '') : '';
  if (place) take(area);
  const likes = place ? find(text, vocabulary.interests) : [];
  const stops = place ? [] : find(text, vocabulary.kinds);
  const visit = /(?:pupunta|punta|dadaan)(?: ako)? sa (?<name>[a-z]\w*)/.exec(text);
  const isOther = stops.length === 0 && visit?.groups?.name;

  return writeAnswer({
    errands: [
      ...stops.map(({ id, words }) => ({
        words,
        kind: id,
        name: /^(kay|kina|sm) /.test(words)
          ? asSaid(words)
          : id === 'meal'
            ? (find(words, vocabulary.meals)[0]?.id ?? '')
            : '',
      })),
      ...(isOther ? [{ words: visit[0], kind: 'other', name: asSaid(isOther) }] : []),
    ],
    explore: { place: asSaid(place), likes: likes.map(({ id }) => id) },
    has,
    ride: ride && rideMatch ? { words: rideMatch[0], name: ride[0] } : null,
  });
}
