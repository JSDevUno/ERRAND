import type { Errands } from '@/language/errands';
import type { BaseRules } from '@/rules/schema';

export type AiStatus =
  | { state: 'unsupported' }
  | { state: 'missing' }
  | { state: 'downloading'; progress: number }
  | { state: 'ready' }
  | { state: 'failed'; reason: 'network' | 'space' | 'damaged' | 'start' };

export interface Ai {
  status(): AiStatus;
  subscribe(listener: () => void): () => void;
  download(): Promise<void>;
  cancelDownload(): void;
  remove(): Promise<void>;
  /** Never throws. Falls back to the rule-based reading. */
  read(
    text: string,
    fallback: Errands,
    rules: BaseRules,
  ): Promise<{ errands: Errands; usedAi: boolean }>;
  /** Null when the AI is not ready or its answer cannot be trusted. */
  explain(facts: string, language: 'fil' | 'en'): Promise<string | null>;
}

/** Qwen3 1.7B, Apache 2.0, 4-bit. Pinned by its SHA-256. */
export const MODEL = {
  repo: 'unsloth/Qwen3-1.7B-GGUF',
  file: 'Qwen3-1.7B-Q4_K_M.gguf',
  sha256: 'b139949c5bd74937ad8ed8c8cf3d9ffb1e99c866c823204dc42c0d91fa181897',
  sizeLabel: '1.1 GB',
} as const;
