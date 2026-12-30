import { File, Paths } from 'expo-file-system';
import type { LlamaContext } from 'llama.rn';

import { MODEL } from './ai.types';

/**
 * The AI has to read its instructions before any sentence, which takes a phone
 * minutes. It does that once: what it has read is saved, and loaded in a moment later.
 */

/** Read and saved in parts, so closing the app does not start it over. */
const PART_LETTERS = 400;
const PREFIX = 'ai-read-';
const partial = new File(Paths.document, `${PREFIX}part`);

/** FNV-1a. Only tells one set of instructions from another. */
function hashOf(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
  }
  return hash.toString(16);
}

const savedFor = (instructions: string): File =>
  new File(Paths.document, `${PREFIX}${hashOf(MODEL.sha256 + instructions)}`);

export const isKnown = (instructions: string): boolean => savedFor(instructions).exists;

export function forgetInstructions(): void {
  for (const entry of Paths.document.list()) {
    if (entry.name.startsWith(PREFIX)) entry.delete();
  }
}

/** Text the AI holds after loading a file. Empty when the file cannot be used. */
async function load(loaded: LlamaContext, file: File): Promise<string> {
  if (!file.exists) return '';
  try {
    return (await loaded.loadSession(file.uri)).prompt;
  } catch (error) {
    // Broken, or from another version of the AI engine.
    console.error('The saved instructions could not be used', error);
    file.delete();
    return '';
  }
}

/** Ends of parts, each just before a space, because words start with their space. */
function endsOf(text: string): number[] {
  const ends: number[] = [];
  for (let at = PART_LETTERS; at < text.length; at += PART_LETTERS) {
    const space = text.indexOf(' ', at);
    if (space > (ends.at(-1) ?? 0)) ends.push(space);
  }
  return [...ends, text.length];
}

/**
 * Leaves the AI just after `opening`, the instructions as this model wants them.
 * `onProgress` is called only when they really have to be read.
 */
export async function recallInstructions(
  loaded: LlamaContext,
  instructions: string,
  opening: string,
  signal: AbortSignal,
  onProgress: (percent: number) => void,
): Promise<void> {
  const saved = savedFor(instructions);
  if ((await load(loaded, saved)) === opening) return;

  const known = await load(loaded, partial);
  const from = opening.startsWith(known) ? known.length : 0;
  const { tokens } = await loaded.tokenize(opening);
  onProgress(Math.floor((from / opening.length) * 100));
  let isSaved = true;
  for (const end of endsOf(opening)) {
    if (signal.aborted) return;
    if (end <= from) continue;
    const text = opening.slice(0, end);
    // A part must split into the same pieces as the whole, or it would be read again.
    const part = (await loaded.tokenize(text)).tokens;
    if (!part.every((token, index) => token === tokens[index])) continue;
    await loaded.completion({ prompt: text, n_predict: 1, temperature: 0 });
    onProgress(Math.min(99, Math.floor((end / opening.length) * 100)));
    isSaved = await loaded.saveSession(partial.uri).then(
      () => true,
      (error: unknown) => {
        // A full phone can still use the AI. It only has to read them again next time.
        console.error('The instructions could not be saved', error);
        return false;
      },
    );
  }
  if (!isSaved) return;
  for (const entry of Paths.document.list()) {
    if (entry.name.startsWith(PREFIX) && entry.name !== partial.name) entry.delete();
  }
  new File(partial.uri).move(savedFor(instructions));
}
