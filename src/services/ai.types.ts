import type { Errands } from '@/language/errands';
import type { BaseRules } from '@/rules/schema';

export type AiStatus =
  /** `memory` when the phone has too little for the model. */
  | { state: 'unsupported'; reason: 'device' | 'memory' }
  | { state: 'missing' }
  | { state: 'downloading'; progress: number }
  /** Reading its instructions for the first time. */
  | { state: 'preparing'; progress: number }
  | { state: 'ready' }
  | { state: 'failed'; reason: 'network' | 'space' | 'damaged' | 'start' };

export interface Ai {
  status(): AiStatus;
  subscribe(listener: () => void): () => void;
  /** Continues where an earlier download stopped. */
  download(): Promise<void>;
  /** Stops the download and keeps what has arrived. */
  pause(): void;
  remove(): Promise<void>;
  /** Reads the instructions if this phone never did. Otherwise the model stays unloaded. */
  learn(rules: BaseRules): void;
  /** Loads the model ahead of time, so the first answer comes sooner. */
  prepare(rules: BaseRules): void;
  /** What the sentence means. Null when the AI could not answer. Never throws. */
  read(text: string, rules: BaseRules): Promise<Errands | null>;
}

/** Qwen3.5 4B, Apache 2.0, 4-bit. Pinned by its SHA-256. The only model in the app. */
export const MODEL = {
  repo: 'unsloth/Qwen3.5-4B-GGUF',
  file: 'Qwen3.5-4B-Q4_K_M.gguf',
  sha256: '00fe7986ff5f6b463e62455821146049db6f9313603938a70800d1fb69ef11a4',
  sizeLabel: '2.7 GB',
  /** Phones sold as "6 GB" report a little over 5 GB. */
  minMemoryBytes: 5_000_000_000,
} as const;
