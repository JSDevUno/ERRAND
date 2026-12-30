import { type BaseRules, OTHER } from '@/rules/schema';
import { errandsSchema, type Errand, type Errands } from './errands';

/**
 * Reads a Taglish sentence with rules. It is instant, works offline, and is the
 * fallback whenever the AI is not installed or gives an unusable answer.
 */

const NUMBER_WORDS: Readonly<Record<string, number>> = {
  una: 1,
  isa: 1,
  dos: 2,
  dalawa: 2,
  tres: 3,
  tatlo: 3,
  kuwatro: 4,
  kwatro: 4,
  apat: 4,
  singko: 5,
  lima: 5,
  sais: 6,
  anim: 6,
  siyete: 7,
  syete: 7,
  pito: 7,
  otso: 8,
  walo: 8,
  nuwebe: 9,
  nwebe: 9,
  siyam: 9,
  diyes: 10,
  dyes: 10,
  sampu: 10,
  onse: 11,
  dose: 12,
};
const WEEKDAYS: readonly string[] = [
  'linggo|sunday',
  'lunes|monday',
  'martes|tuesday',
  'miyerkoles|miyerkules|wednesday',
  'huwebes|thursday',
  'biyernes|friday',
  'sabado|saturday',
];
const TIME =
  String.raw`(?:(?:alas?|ala)[ -]?(?<word>${Object.keys(NUMBER_WORDS).join('|')})|(?<hour>\d{1,2})(?::(?<minute>\d{2}))?)` +
  String.raw`(?: ?(?<period>am|pm|a\.m\.|p\.m\.|n[ga]n? (?:umaga|tanghali|hapon|gabi|madaling araw)|sa (?:umaga|hapon|gabi)))?(?!\d|,\d|\w)`;
const OPTIONAL = String.raw`kung (?:kaya|may (?:oras|time)|pwede|puwede|aabot)(?: pa)?|if (?:may|there'?s|i have) (?:oras|time)|if possible|optional`;

const word = (pattern: string): string => String.raw`(?<![\w-])(?:${pattern})(?!\w)`;
const blank = (text: string, from: number, length: number): string =>
  text.slice(0, from) + '·'.repeat(length) + text.slice(from + length);

export const normalise = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[“”"]/g, ' ')
    .replace(/\s+/g, ' ')
    // "magkakape" and "magkape" are the same errand.
    .replace(/(?<!\w)mag([a-z]{2})\1/g, 'mag$1')
    .trim();

/** Like `matchAll`, which loses named groups in Hermes, the engine on Android. */
function allMatches(pattern: RegExp, text: string): RegExpExecArray[] {
  const found: RegExpExecArray[] = [];
  pattern.lastIndex = 0;
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    found.push(match);
    // An empty match would repeat forever.
    if (!match[0]) pattern.lastIndex += 1;
  }
  return found;
}

function toMinute(groups: Record<string, string | undefined>): number | null {
  const spoken = groups.word ? NUMBER_WORDS[groups.word] : Number(groups.hour);
  const minutes = Number(groups.minute ?? 0);
  if (spoken === undefined || spoken > 23 || minutes > 59) return null;

  const period = groups.period ?? '';
  if (spoken > 12) return spoken * 60 + minutes;
  let hour = spoken % 12;
  const isMorning = /^a|umaga|madaling/.test(period);
  const isLater = /^p|hapon|gabi|tanghali/.test(period);
  // Without a period, 7 to 11 means morning and 12 to 6 means afternoon.
  if (isLater || (!isMorning && (spoken < 7 || spoken === 12))) hour += 12;
  return hour * 60 + minutes;
}

interface Found {
  kind: string;
  from: number;
  to: number;
}

/**
 * Turns plain words from the rules into a safe pattern. Spaces also match a
 * hyphen or nothing, and `*` matches one word.
 */
const phrase = (text: string): string =>
  normalise(text)
    .replace(/[.+?^${}()|[\]\\]/g, String.raw`\$&`)
    .replace(/[ -]+/g, '[ -]?')
    .replace(/\*/g, '[a-z]+');

interface Vocabulary {
  kinds: { id: string; pattern: RegExp }[];
  meals: { name: string; pattern: RegExp }[];
  items: { id: string; pattern: string }[];
  services: { kind: string; id: string; pattern: RegExp }[];
  /** Words for looking around, followed by the name of an area. */
  explore: RegExp;
  interests: { id: string; pattern: RegExp }[];
  /** Kinds of stops people visit for fun. */
  outings: ReadonlySet<string>;
}

/** Up to five words, ending before a word that starts something else. */
const NOT_A_NAME = String.raw`sa|ng|nang|at|and|para|for|with|kasama|muna|tapos|then|saka|gusto|yung|may|lang|po|mga`;
const AREA_NAME = String.raw`(?!(?:${NOT_A_NAME})(?!\w))[a-z0-9][\w'.-]*(?: (?!(?:${NOT_A_NAME})(?!\w))[\w'.-]+){0,4}`;

const vocabularies = new WeakMap<BaseRules, Vocabulary>();

/** Builds the patterns once per version of the rules. */
function vocabularyOf(rules: BaseRules): Vocabulary {
  const known = vocabularies.get(rules);
  if (known) return known;
  const anyOf = (words: readonly string[]): string =>
    [...words]
      .sort((a, b) => b.length - a.length)
      .map(phrase)
      .join('|');
  const made: Vocabulary = {
    kinds: rules.kinds
      .filter((kind) => kind.words.length > 0)
      .map((kind) => ({ id: kind.id, pattern: new RegExp(word(anyOf(kind.words)), 'g') })),
    meals: rules.meals.map((meal) => ({
      name: meal.name.fil,
      pattern: new RegExp(anyOf(meal.words)),
    })),
    items: rules.items
      .filter((item) => item.words.length > 0)
      .map((item) => ({ id: item.id, pattern: anyOf(item.words) })),
    services: rules.kinds.flatMap((kind) =>
      kind.services.map(({ id, words }) => ({
        kind: kind.id,
        id,
        pattern: new RegExp(word(anyOf(words))),
      })),
    ),
    explore: new RegExp(
      String.raw`${word(anyOf(rules.explore.words))}(?:[ ·]+(?:kami|tayo|ako|lang|muna|naman|ulit|ng|sa|in|of|to|at|around|near))*[ ·]+(?<name>${AREA_NAME})`,
    ),
    interests: rules.explore.interests.map(({ id, words }) => ({
      id,
      pattern: new RegExp(word(anyOf(words)), 'g'),
    })),
    outings: new Set(rules.explore.interests.map(({ kind }) => kind)),
  };
  vocabularies.set(rules, made);
  return made;
}

function findKinds(text: string, { kinds }: Vocabulary): Found[] {
  const found = kinds.flatMap(({ id, pattern }) =>
    allMatches(pattern, text).map((match) => ({
      kind: id,
      from: match.index,
      to: match.index + match[0].length,
    })),
  );
  // Longest match wins, so "nbi clearance" is not also read as something shorter.
  found.sort((a, b) => b.to - b.from - (a.to - a.from) || a.from - b.from);
  const kept: Found[] = [];
  for (const item of found) {
    if (kept.every((other) => item.to <= other.from || item.from >= other.to)) kept.push(item);
  }
  return kept.sort((a, b) => a.from - b.from);
}

const titleCase = (text: string): string =>
  text.replace(
    /(^|[\s-])(\w)/g,
    (_, space: string, letter: string) => space + letter.toUpperCase(),
  );

/** Text a word stood for: the name after "kay", or which meal it is. */
function titleOf(kindId: string, words: string, rules: BaseRules, { meals }: Vocabulary) {
  const kind = rules.kinds.find((other) => other.id === kindId);
  if (kind?.isMeal) return meals.find(({ pattern }) => pattern.test(words))?.name ?? null;
  const plain = (text: string): string => normalise(text).replace(/[ -]/g, '');
  const isExact = kind?.words.some((known) => plain(known) === plain(words));
  const hasName = kind?.words.some((known) => known.includes('*'));
  return hasName && !isExact ? titleCase(words) : null;
}

const DESTINATION = new RegExp(
  String.raw`(?<!\w)(?:p?u?punta|pupuntahan|dadaan|daan|bibisita|bisita|go|visit|stop by|drop by)(?:ng| muna| din| rin| ako| kami| tayo| ulit)*(?: sa| kay| kina| to| ni)? (?<name>[a-z0-9][\w'&.-]*(?: (?!sa |ng |nang |at |para |muna|din|rin|mga |tapos)[\w'&.-]+){0,3})`,
);

/** Reads "gala sa Batangas". The rest of the sentence can say what the user likes. */
function readArea(text: string, vocabulary: Vocabulary) {
  const match = vocabulary.explore.exec(text);
  const full = match?.groups?.name;
  if (!match || !full) return null;
  // Speech has no commas, so what the user likes can follow the name right away.
  const likes = vocabulary.interests
    .flatMap(({ pattern }) => allMatches(pattern, full).map((like) => like.index))
    .filter((index) => index > 0);
  const name = full.slice(0, Math.min(full.length, ...likes)).trim();
  // "Gala sa mall" is an ordinary stop. "Gala sa Palawan" is not about sending money.
  const isStop = findKinds(name, vocabulary).some(
    ({ kind, from, to }) => to - from === name.length && vocabulary.outings.has(kind),
  );
  if (isStop) return null;
  const length = match[0].length - full.length + name.length;
  return { place: titleCase(name), text: blank(text, match.index, length) };
}

const FILLER = new RegExp(
  word(
    'at|and|mga|ng|sa|yung|ang|saka|lang|po|with|may|gusto|ko|namin|natin|sana|some|puro|tsaka|or|o',
  ),
  'g',
);

/** What the user likes, when the words say nothing else. */
function likesIn(text: string, { interests }: Vocabulary): string[] | null {
  const liked: string[] = [];
  let rest = text;
  for (const { id, pattern } of interests) {
    const matches = allMatches(pattern, rest);
    if (matches.length === 0) continue;
    liked.push(id);
    for (const match of matches) rest = blank(rest, match.index, match[0].length);
  }
  const isOnlyLikes = !/[a-z0-9]/.test(rest.replace(FILLER, ' '));
  return liked.length > 0 && isOnlyLikes ? liked : null;
}

export function readErrands(input: string, rules: BaseRules): Errands {
  const vocabulary = vocabularyOf(rules);
  let text = normalise(input).slice(0, 1000);
  const take = (pattern: RegExp): RegExpExecArray | null => {
    const match = pattern.exec(text);
    if (match) text = blank(text, match.index, match[0].length);
    return match;
  };
  const takeTime = (before: string): number | null => {
    const match = take(new RegExp(`${word(before)}[^.,;·]{0,18}?${TIME}`));
    return match?.groups ? toMinute(match.groups) : null;
  };

  const budgetMatch =
    take(/(?:budget|pera)(?: ko)?(?: na| ay| is|:)* ?(?:₱|php|p)? ?(?<amount>\d[\d,]*)/) ??
    take(/(?:₱|php) ?(?<amount>\d[\d,]*)(?: (?:lang )?(?:ang )?budget(?: ko)?)?/) ??
    take(/(?<amount>\d[\d,]*)(?: pesos?)?(?: lang)?(?: ang)? (?:budget|pesos?)(?: ko)?/);
  const returnBy = takeTime(
    String.raw`(?:dapat |kailangan )?(?:naka|maka|ma)?-?uuwi|(?:naka|maka)?-?uwi|pag-?uwi|nasa bahay|be home|back home|home by`,
  );
  const departAt = takeTime(String.raw`aalis|alis|umalis|leave|start`);

  const has: string[] = [];
  for (const { id: item, pattern } of vocabulary.items) {
    const owned = new RegExp(
      String.raw`(?<!\w)(?:may(?:roon|ron)?|meron|dala ko|hawak ko|i have|have)(?: na)?(?: ako(?:ng)?| ang| my| an?)*(?: na)? (?:${pattern})(?: na)?(?: ako)?(?!\w)`,
    );
    if (take(owned)) has.push(item);
  }

  const ride =
    (take(/(?<!\w)(?:mag.?)?(?:commute|jeep|tren|mrt|lrt|bus)(?!\w)/) && ('commute' as const)) ??
    (take(/(?<!\w)(?:naka.?|mag.?|gamit (?:ang )?)motor(?!\w)/) && ('motor' as const)) ??
    (take(/(?<!\w)(?:(?:naka.?|mag.?|gamit (?:ang )?)kotse|magda.?drive|by car)(?!\w)/) &&
      ('car' as const));

  let dayOffset: number | null = null;
  if (take(/(?<!\w)(?:sa )?makalawa(?!\w)/)) dayOffset = 2;
  else if (take(/(?<!\w)(?:bukas ng|bukas|tomorrow)(?! (?:hanggang|pa|ba)\b)(?!\w)/)) dayOffset = 1;
  else if (take(/(?<!\w)(?:ngayon(?:g araw)?|mamaya(?:ng)?|today)(?!\w)/)) dayOffset = 0;
  const weekday = WEEKDAYS.findIndex((names) =>
    take(new RegExp(String.raw`(?<!\w)(?:(?:sa|this|next|on) )?(?:${names})(?!\w)`)),
  );

  const area = readArea(text, vocabulary);
  if (area) text = area.text;
  const liked = new Set<string>();

  const clauses = text
    .replace(new RegExp(`(${OPTIONAL}),`, 'g'), '$1 ')
    .split(/[.,;\n]| (?:tapos|then|saka|pagkatapos|after(?: that)?|bago|and|pati) | at (?!\d|alas)/)
    .map((clause) => clause.trim())
    .filter(Boolean);

  const errands: Errand[] = [];
  const optionalPattern = new RegExp(OPTIONAL);
  for (const raw of clauses) {
    const isOptional = optionalPattern.test(raw);
    let clause = raw.replace(optionalPattern, ' ').trim();
    if (!clause) {
      const previous = errands.at(-1);
      if (previous && isOptional) previous.must = false;
      continue;
    }

    const times: { at: number; from: number }[] = [];
    for (const match of allMatches(new RegExp(String.raw`(?<![\w₱,])${TIME}`, 'g'), clause)) {
      const isExplicit =
        match.groups?.word ||
        match.groups?.period ||
        match.groups?.minute ||
        /(?:ng|nang|at|@|mga) $/.test(clause.slice(0, match.index));
      const at = isExplicit && match.groups ? toMinute(match.groups) : null;
      if (at === null) continue;
      times.push({ at, from: match.index });
      clause = blank(clause, match.index, match[0].length);
    }

    const likes = area && times.length === 0 ? likesIn(clause, vocabulary) : null;
    if (likes) {
      likes.forEach((like) => liked.add(like));
      continue;
    }

    const found: { kind: string; title: string | null; from: number }[] = findKinds(
      clause,
      vocabulary,
    ).map(({ kind, from, to }) => ({
      kind,
      from,
      title: titleOf(kind, clause.slice(from, to), rules, vocabulary),
    }));
    if (found.length === 0) {
      const match = DESTINATION.exec(clause);
      const name = match?.groups?.name?.replace(/·.*/, '').trim();
      if (match && name) found.push({ kind: OTHER, title: titleCase(name), from: match.index });
    }

    const added = found.map(({ kind, title, from }): { from: number; errand: Errand } => ({
      from,
      errand: {
        kind,
        title,
        at: null,
        must: !isOptional,
        service:
          vocabulary.services.find((s) => s.kind === kind && s.pattern.test(clause))?.id ?? null,
      },
    }));
    for (const time of times) {
      const nearest = [...added].sort(
        (a, b) => Math.abs(a.from - time.from) - Math.abs(b.from - time.from),
      )[0]?.errand;
      const target = nearest ?? errands.at(-1);
      if (target && target.at === null) target.at = time.at;
    }
    errands.push(...added.map(({ errand }) => errand));
  }

  return errandsSchema.parse({
    errands: mergeRepeats(errands),
    has,
    dayOffset,
    weekday: weekday < 0 ? null : weekday,
    departAt,
    returnBy,
    budget: budgetMatch?.groups?.amount
      ? Math.min(1_000_000, Number(budgetMatch.groups.amount.replace(/,/g, '')))
      : null,
    ride: ride ?? null,
    explore: area ? { place: area.place, interests: [...liked] } : null,
  });
}

/** "Kukuha ng passport sa DFA" names one errand twice. Two names mean two places. */
function mergeRepeats(errands: readonly Errand[]): Errand[] {
  const merged: Errand[] = [];
  for (const errand of errands) {
    const same = merged.find(
      (other) =>
        other.kind === errand.kind &&
        (other.title === errand.title || !other.title || !errand.title),
    );
    if (same) {
      same.at ??= errand.at;
      same.title ??= errand.title;
      same.must ||= errand.must;
      same.service ??= errand.service;
    } else {
      merged.push({ ...errand });
    }
  }
  return merged.slice(0, 20);
}
