/**
 * Reads exact details with grammar: clock times, days, money, and "kung kaya".
 * What the errands are is for the AI. A wrong time breaks a plan, so times are
 * never left to it.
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
const AFTER_TIME =
  /^\s*(?:$|[^\w\s]|(?:tapos|at|and|then|sa|para|bago|kung|saka|kasama|with|for)(?!\w))/;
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

export interface Details {
  dayOffset: number | null;
  weekday: number | null;
  departAt: number | null;
  returnBy: number | null;
  budget: number | null;
  /** Other clock times, with where they are in the cleaned sentence. */
  times: { at: number; from: number }[];
  /** Parts of the sentence that are only "kung kaya". */
  optionalAt: { from: number; to: number }[];
}

export function readDetails(input: string): Details {
  const clean = normalise(input).slice(0, 1000);
  let text = clean;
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

  let dayOffset: number | null = null;
  if (take(/(?<!\w)(?:sa )?makalawa(?!\w)/)) dayOffset = 2;
  else if (take(/(?<!\w)(?:bukas ng|bukas|tomorrow)(?! (?:hanggang|pa|ba)\b)(?!\w)/)) dayOffset = 1;
  else if (take(/(?<!\w)(?:ngayon(?:g araw)?|mamaya(?:ng)?|today)(?!\w)/)) dayOffset = 0;
  const weekday = WEEKDAYS.findIndex((names) =>
    take(new RegExp(String.raw`(?<!\w)(?:(?:sa|this|next|on) )?(?:${names})(?!\w)`)),
  );

  const times: Details['times'] = [];
  for (const match of allMatches(new RegExp(String.raw`(?<![\w₱,])${TIME}`, 'g'), text)) {
    const isExplicit =
      match.groups?.word ||
      match.groups?.period ||
      match.groups?.minute ||
      // "Ng 2" is a time. "Ng 2 kilong bigas" is not.
      (/(?:ng|nang|at|@|mga) $/.test(text.slice(0, match.index)) &&
        AFTER_TIME.test(text.slice(match.index + match[0].length)));
    const at = isExplicit && match.groups ? toMinute(match.groups) : null;
    if (at !== null) times.push({ at, from: match.index });
  }

  const optionalAt = allMatches(new RegExp(OPTIONAL, 'g'), clean).map(({ index, 0: found }) => {
    const before = clean.slice(0, index).trimEnd();
    const after = clean.slice(index + found.length);
    // "Kunin ang laundry kung kaya" is about what came before it.
    const isAtEnd =
      /^\s*(?:[.;\n]|$)/.test(after) ||
      (/^\s*,/.test(after) && !/[.,;\n]$/.test(before) && before !== '');
    const from =
      Math.max(...['.', ';', '\n', ','].map((stop) => before.slice(0, -1).lastIndexOf(stop))) + 1;
    const end = after.replace(/^\s*,/, ' ').search(/[.,;\n]| tapos /);
    return isAtEnd
      ? { from: Math.max(from, before.lastIndexOf(' tapos ') + 1), to: index }
      : { from: index, to: end < 0 ? clean.length : index + found.length + end };
  });

  return {
    dayOffset,
    weekday: weekday < 0 ? null : weekday,
    departAt,
    returnBy,
    budget: budgetMatch?.groups?.amount
      ? Math.min(1_000_000, Number(budgetMatch.groups.amount.replace(/,/g, '')))
      : null,
    times,
    optionalAt,
  };
}
