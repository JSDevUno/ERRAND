import { totalMemory } from 'expo-device';
import { fetch as download } from 'expo/fetch';
import { File, FileMode, Paths } from 'expo-file-system';
import { initLlama, type LlamaContext } from 'llama.rn';
import { z } from 'zod';

import type { Errands } from '@/language/errands';
import { answerJsonSchema, parseAnswer, toErrands, understandPrompt } from '@/language/understand';
import type { BaseRules } from '@/rules/schema';
import { type Ai, type AiStatus, MODEL } from './ai.types';

/** The model runs on the phone. Text the user types never leaves it. */
const model = new File(Paths.document, MODEL.file);
const partial = new File(Paths.document, `${MODEL.file}.part`);
const fileUrl = `https://huggingface.co/${MODEL.repo}/resolve/main/${MODEL.file}`;
const listUrl = `https://huggingface.co/api/models/${MODEL.repo}/tree/main`;
const listSchema = z.array(
  z.object({ path: z.string(), size: z.number(), lfs: z.object({ oid: z.string() }).optional() }),
);
/** Downloaded piece by piece, so a lost connection costs one piece, not everything. */
const PIECE_BYTES = 16 * 1024 * 1024;
const TRIES = 5;
/** Room for the instructions, the sentence, and the answer. */
const CONTEXT_TOKENS = 3072;

const hasMemory = totalMemory === null || totalMemory >= MODEL.minMemoryBytes;
let status: AiStatus = !hasMemory
  ? { state: 'unsupported', reason: 'memory' }
  : { state: model.exists ? 'ready' : 'missing' };
let context: Promise<LlamaContext> | null = null;
let abort: AbortController | null = null;
/** One request at a time: the phone cannot run two. */
let queue: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();

function setStatus(next: AiStatus): void {
  status = next;
  listeners.forEach((listener) => listener());
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Size of the pinned file, or null when the server no longer has that exact file. */
async function pinnedSize(signal: AbortSignal): Promise<number | null> {
  const response = await download(listUrl, { signal });
  if (!response.ok) throw new Error(`Model list failed: ${response.status}`);
  const entry = listSchema.parse(await response.json()).find((item) => item.path === MODEL.file);
  return entry?.lfs?.oid === MODEL.sha256 ? entry.size : null;
}

async function getPiece(from: number, size: number, signal: AbortSignal): Promise<Uint8Array> {
  const to = Math.min(from + PIECE_BYTES, size) - 1;
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await download(fileUrl, {
        headers: { Range: `bytes=${from}-${to}` },
        signal,
      });
      // Anything but 206 would be the whole file, or an error page.
      if (response.status !== 206) throw new Error(`Download answered ${response.status}`);
      const bytes = await response.bytes();
      if (bytes.length !== to - from + 1) throw new Error('A piece arrived incomplete');
      return bytes;
    } catch (error) {
      if (signal.aborted || attempt === TRIES) throw error;
      await wait(1000 * 2 ** attempt);
    }
  }
}

async function getModel(): Promise<void> {
  if (status.state !== 'missing' && status.state !== 'failed') return;
  setStatus({ state: 'downloading', progress: 0 });
  abort = new AbortController();
  const { signal } = abort;
  try {
    const size = await pinnedSize(signal);
    if (size === null) return setStatus({ state: 'failed', reason: 'damaged' });
    if (partial.exists && partial.size > size) partial.delete();
    if (!partial.exists) partial.create();
    if (Paths.availableDiskSpace < (size - partial.size) * 1.1) {
      return setStatus({ state: 'failed', reason: 'space' });
    }
    const handle = partial.open(FileMode.ReadWrite);
    try {
      let have = partial.size;
      handle.offset = have;
      while (have < size) {
        setStatus({ state: 'downloading', progress: Math.floor((have / size) * 100) });
        const piece = await getPiece(have, size, signal);
        await handle.writeBytes(piece);
        have += piece.length;
      }
    } finally {
      handle.close();
    }
    partial.move(new File(Paths.document, MODEL.file));
    setStatus({ state: 'ready' });
  } catch (error) {
    if (!signal.aborted) console.error('Model download stopped', error);
    setStatus(signal.aborted ? { state: 'missing' } : { state: 'failed', reason: 'network' });
  } finally {
    abort = null;
  }
}

/** Runs one job with the loaded model, after the jobs before it. */
function run<T>(job: (loaded: LlamaContext) => Promise<T>): Promise<T | null> {
  if (status.state !== 'ready') return Promise.resolve(null);
  const result = queue.then(async () => {
    try {
      context ??= initLlama({
        model: new File(Paths.document, MODEL.file).uri,
        n_ctx: CONTEXT_TOKENS,
        n_gpu_layers: 0,
      });
      return await job(await context);
    } catch (error) {
      console.error('The AI could not run', error);
      context = null;
      setStatus({ state: 'failed', reason: 'start' });
      return null;
    }
  });
  queue = result;
  return result;
}

const ask = (text: string, rules: BaseRules, tokens: number) =>
  run(async (loaded) => {
    const result = await loaded.completion({
      messages: [
        { role: 'system', content: understandPrompt(rules) },
        { role: 'user', content: text },
      ],
      jinja: true,
      enable_thinking: false,
      temperature: 0,
      n_predict: tokens,
      response_format: {
        type: 'json_schema',
        json_schema: { strict: true, schema: answerJsonSchema(rules) },
      },
    });
    return result.content || result.text;
  });

let preparedFor: BaseRules | null = null;

export const ai: Ai = {
  status: () => status,
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  download: getModel,
  pause: () => abort?.abort(),
  async remove() {
    abort?.abort();
    await queue;
    const running = context;
    context = null;
    preparedFor = null;
    await running?.then((loaded) => loaded.release()).catch(() => undefined);
    for (const file of [new File(Paths.document, MODEL.file), partial]) {
      if (file.exists) file.delete();
    }
    if (hasMemory) setStatus({ state: 'missing' });
  },
  prepare(rules) {
    if (preparedFor === rules || status.state !== 'ready') return;
    preparedFor = rules;
    // The instructions are the longest part. Once read, they stay in memory.
    void ask('.', rules, 1);
  },
  async read(text, rules): Promise<Errands | null> {
    const sentence = text.trim().slice(0, 600);
    const answer = parseAnswer((await ask(sentence, rules, 500)) ?? '');
    return answer && toErrands(answer, sentence, rules);
  },
};
