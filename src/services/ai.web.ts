import { parseAnswer, toErrands } from '@/language/understand';
import type { Ai, AiStatus } from './ai.types';

/** Set by the browser tests to stand in for the model, which only runs on phones. */
interface Stand {
  standInAi?: (text: string) => Promise<string>;
  /** Start as a new phone does, before the download. */
  isAiMissing?: boolean;
}
const { standInAi, isAiMissing } = globalThis as Stand;

let status: AiStatus = !standInAi
  ? { state: 'unsupported', reason: 'device' }
  : { state: isAiMissing ? 'missing' : 'ready' };
const listeners = new Set<() => void>();
const setStatus = (next: AiStatus): void => {
  status = next;
  listeners.forEach((listener) => listener());
};

/** The browser build is only for development and tests; it has no on-device AI. */
export const ai: Ai = {
  status: () => status,
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  async download() {
    setStatus({ state: 'downloading', progress: 40 });
    setTimeout(() => status.state === 'downloading' && setStatus({ state: 'ready' }), 2000);
  },
  pause: () => setStatus({ state: 'missing' }),
  async remove() {
    if (standInAi) setStatus({ state: 'missing' });
  },
  prepare: () => undefined,
  async read(text, rules) {
    const answer = parseAnswer((await standInAi?.(text)) ?? '');
    return answer && toErrands(answer, text, rules);
  },
};
