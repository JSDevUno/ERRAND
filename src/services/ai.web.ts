import type { Ai } from './ai.types';

/** The browser build is only for development and tests; it has no on-device AI. */
export const ai: Ai = {
  status: () => ({ state: 'unsupported' }),
  subscribe: () => () => undefined,
  download: async () => undefined,
  cancelDownload: () => undefined,
  remove: async () => undefined,
  read: async (_text, fallback) => ({ errands: fallback, usedAi: false }),
  explain: async () => null,
};
