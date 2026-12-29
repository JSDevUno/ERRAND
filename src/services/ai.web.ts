import type { Ai, AiStatus } from './ai.types';

/** One shared object, because React compares it by identity. */
const UNSUPPORTED: AiStatus = { state: 'unsupported' };

/** The browser build is only for development and tests; it has no on-device AI. */
export const ai: Ai = {
  status: () => UNSUPPORTED,
  subscribe: () => () => undefined,
  download: async () => undefined,
  cancelDownload: () => undefined,
  remove: async () => undefined,
  read: async (_text, fallback) => ({ errands: fallback, usedAi: false }),
  explain: async () => null,
};
