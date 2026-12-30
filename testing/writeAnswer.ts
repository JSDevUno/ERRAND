/** What a test wants the AI to have understood. */
export interface Understood {
  errands: { words: string; kind: string; name?: string }[];
  explore: { place: string; likes: string[] };
  /** Name of each thing, with the words that say so. */
  has: { words: string; item: string }[];
  ride: { words: string; name: string } | null;
}

/** Writes it in the lines the AI uses. See src/language/understand.ts. */
export function writeAnswer({ errands, explore, has, ride }: Understood): string {
  const about = explore.place
    ? errands.length > 0
      ? 'both'
      : 'explore'
    : errands.length > 0
      ? 'errands'
      : 'nothing';
  const line = (words: string, ...parts: string[]): string =>
    `${words} = ${parts.filter(Boolean).join(', ')}`;
  return [
    about,
    ...errands.map(({ words, kind, name = '' }) => line(words, kind, name)),
    ...(explore.place ? [line(explore.place, 'explore', ...explore.likes)] : []),
    ...has.map(({ words, item }) => line(words, 'has', item)),
    ...(ride ? [line(ride.words, 'ride', ride.name)] : []),
  ].join('\n');
}
