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
  const line = (kind: string, words: string, more: string): string =>
    `${kind}: ${words}${more ? ` = ${more}` : ''}`;
  return [
    about,
    ...errands.map(({ words, kind, name = '' }) => line(kind, words, name)),
    ...(explore.place ? [line('explore', explore.place, explore.likes.join(', '))] : []),
    ...has.map(({ words, item }) => line('has', words, item)),
    ...(ride ? [line('ride', ride.words, ride.name)] : []),
  ].join('\n');
}
