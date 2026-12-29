import { File, Paths } from 'expo-file-system';
import { initLlama, type LlamaContext } from 'llama.rn';
import { z } from 'zod';

import {
  acceptErrands,
  acceptExplanation,
  errandsJsonSchema,
  explainPrompt,
  readPrompt,
} from '@/language/aiPrompt';
import { type Ai, type AiStatus, MODEL } from './ai.types';

/** The model runs on the phone. Text the user types never leaves it. */
const model = new File(Paths.document, MODEL.file);
const partial = new File(Paths.document, `${MODEL.file}.part`);
const fileUrl = `https://huggingface.co/${MODEL.repo}/resolve/main/${MODEL.file}`;
const listUrl = `https://huggingface.co/api/models/${MODEL.repo}/tree/main`;
const listSchema = z.array(
  z.object({ path: z.string(), size: z.number(), lfs: z.object({ oid: z.string() }).optional() }),
);

let status: AiStatus = { state: model.exists ? 'ready' : 'missing' };
let context: Promise<LlamaContext> | null = null;
let abort: AbortController | null = null;
/** One request at a time: the phone cannot run two. */
let queue: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();

function setStatus(next: AiStatus): void {
  status = next;
  listeners.forEach((listener) => listener());
}

/** Size of the pinned file, or null when the server no longer has that exact file. */
async function pinnedSize(signal: AbortSignal): Promise<number | null> {
  const response = await fetch(listUrl, { signal });
  if (!response.ok) throw new Error(`Model list failed: ${response.status}`);
  const entry = listSchema.parse(await response.json()).find((item) => item.path === MODEL.file);
  return entry?.lfs?.oid === MODEL.sha256 ? entry.size : null;
}

async function download(): Promise<void> {
  if (status.state === 'downloading' || status.state === 'ready') return;
  setStatus({ state: 'downloading', progress: 0 });
  abort = new AbortController();
  const { signal } = abort;
  try {
    const size = await pinnedSize(signal);
    if (size === null) return setStatus({ state: 'failed', reason: 'damaged' });
    if (Paths.availableDiskSpace < size * 1.1) {
      return setStatus({ state: 'failed', reason: 'space' });
    }
    if (partial.exists) partial.delete();
    let shown = 0;
    await File.createDownloadTask(fileUrl, partial, {
      signal,
      onProgress: ({ bytesWritten }) => {
        const progress = Math.floor((bytesWritten / size) * 100);
        if (progress > shown) {
          shown = progress;
          setStatus({ state: 'downloading', progress });
        }
      },
    }).downloadAsync();
    if (partial.size !== size) {
      partial.delete();
      return setStatus({ state: 'failed', reason: 'damaged' });
    }
    partial.move(model);
    setStatus({ state: 'ready' });
  } catch {
    if (partial.exists) partial.delete();
    setStatus(signal.aborted ? { state: 'missing' } : { state: 'failed', reason: 'network' });
  } finally {
    abort = null;
  }
}

async function ask(system: string, user: string, schema?: object): Promise<string | null> {
  if (status.state !== 'ready') return null;
  const job = queue.then(async () => {
    try {
      context ??= initLlama({ model: model.uri, n_ctx: 2048, n_gpu_layers: 0 });
      const result = await (
        await context
      ).completion({
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        jinja: true,
        enable_thinking: false,
        temperature: 0,
        n_predict: schema ? 600 : 120,
        ...(schema
          ? { response_format: { type: 'json_schema', json_schema: { strict: true, schema } } }
          : {}),
      });
      return result.content || result.text;
    } catch {
      context = null;
      setStatus({ state: 'failed', reason: 'start' });
      return null;
    }
  });
  queue = job;
  return job;
}

export const ai: Ai = {
  status: () => status,
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  download,
  cancelDownload: () => abort?.abort(),
  async remove() {
    abort?.abort();
    await queue;
    const running = context;
    context = null;
    await running?.then((loaded) => loaded.release()).catch(() => undefined);
    if (model.exists) model.delete();
    setStatus({ state: 'missing' });
  },
  async read(text, fallback, rules) {
    const answer = await ask(readPrompt(rules), text.slice(0, 600), errandsJsonSchema(rules));
    if (answer === null) return { errands: fallback, usedAi: false };
    const errands = acceptErrands(answer, fallback, rules);
    return { errands, usedAi: errands !== fallback };
  },
  async explain(facts, language) {
    const answer = await ask(explainPrompt(language), facts);
    return answer === null ? null : acceptExplanation(answer, facts);
  },
};
