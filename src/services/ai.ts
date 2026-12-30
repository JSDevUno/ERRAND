import { totalMemory } from 'expo-device';
import { DownloadTask, File, Paths } from 'expo-file-system';
import { initLlama, type LlamaContext } from 'llama.rn';
import { Platform } from 'react-native';
import { z } from 'zod';

import type { Errands } from '@/language/errands';
import { answerGrammar, parseAnswer, toErrands, understandPrompt } from '@/language/understand';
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
/** Connections drop often on mobile data. Giving up waits until this many bring nothing. */
const TRIES = 6;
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
  const response = await fetch(listUrl, { signal });
  if (!response.ok) throw new Error(`Model list failed: ${response.status}`);
  const entry = listSchema.parse(await response.json()).find((item) => item.path === MODEL.file);
  return entry?.lfs?.oid === MODEL.sha256 ? entry.size : null;
}

/** Android writes straight to storage, so the file never has to fit in memory. */
function taskFor(size: number, signal: AbortSignal): Promise<File | null> {
  const options = {
    signal,
    onProgress: ({ bytesWritten }: { bytesWritten: number }) => {
      const progress = Math.min(99, Math.floor((bytesWritten / size) * 100));
      if (status.state === 'downloading' && status.progress !== progress) {
        setStatus({ state: 'downloading', progress });
      }
    },
  };
  const have = partial.exists ? partial.size : 0;
  // On Android, the saved position is simply how many bytes have arrived.
  if (have > 0 && Platform.OS === 'android') {
    const saved = { url: fileUrl, fileUri: partial.uri, isDirectory: false, resumeData: `${have}` };
    return DownloadTask.fromSavable(saved, options).resumeAsync();
  }
  if (partial.exists) partial.delete();
  return File.createDownloadTask(fileUrl, partial, options).downloadAsync();
}

/** Keeps going after lost connections, for as long as more of the file arrives. */
async function getAll(size: number, signal: AbortSignal): Promise<void> {
  for (let failures = 0; !partial.exists || partial.size < size;) {
    const before = partial.exists ? partial.size : 0;
    try {
      await taskFor(size, signal);
    } catch (error) {
      if (signal.aborted) throw error;
      failures = partial.exists && partial.size > before ? 0 : failures + 1;
      if (failures === TRIES) throw error;
      await wait(1000 * 2 ** failures);
    }
  }
}

async function getModel(): Promise<void> {
  if (status.state !== 'missing' && status.state !== 'failed') return;
  // It is here, but could not start. Closing other apps may have helped.
  if (new File(Paths.document, MODEL.file).exists) return setStatus({ state: 'ready' });
  setStatus({ state: 'downloading', progress: 0 });
  abort = new AbortController();
  const { signal } = abort;
  try {
    const size = await pinnedSize(signal);
    if (size === null) return setStatus({ state: 'failed', reason: 'damaged' });
    if (partial.exists && partial.size > size) partial.delete();
    const missing = size - (partial.exists ? partial.size : 0);
    if (Paths.availableDiskSpace < missing * 1.05) {
      return setStatus({ state: 'failed', reason: 'space' });
    }
    await getAll(size, signal);
    if (partial.size !== size) {
      partial.delete();
      return setStatus({ state: 'failed', reason: 'network' });
    }
    // A moved file object follows its file, so `partial` itself must stay.
    new File(partial.uri).move(new File(Paths.document, MODEL.file));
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
      grammar: answerGrammar(rules),
    });
    console.warn('DIAG ' + JSON.stringify({ ...result, completion_probabilities: undefined, audio_tokens: undefined }).slice(0, 1500));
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
    console.warn('DIAG start');
    const sentence = text.trim().slice(0, 600);
    const answer = parseAnswer((await ask(sentence, rules, 500)) ?? '');
    return answer && toErrands(answer, sentence, rules);
  },
};
