import { parseRules } from '@/rules/rules';
import type { BaseRules } from '@/rules/schema';

/** The public copy anyone can read. Only the repo owner can change it. */
const URL = 'https://raw.githubusercontent.com/JSDevUno/ERRAND/main/rules.json';
const TIMEOUT_MS = 10_000;
const MAX_LENGTH = 1_000_000;

export type RulesUpdate =
  { state: 'newer'; rules: BaseRules; text: string } | { state: 'current' | 'offline' | 'damaged' };

/** Looks for newer rules. Anything damaged or older is ignored. */
export async function checkRules(
  current: BaseRules,
  fetcher: typeof fetch = fetch,
): Promise<RulesUpdate> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const response = await fetcher(URL, { signal: abort.signal, cache: 'no-store' });
    if (!response.ok) return { state: 'offline' };
    const text = await response.text();
    const rules = text.length <= MAX_LENGTH ? parseRules(text) : null;
    if (!rules) return { state: 'damaged' };
    return rules.revision > current.revision
      ? { state: 'newer', rules, text }
      : { state: 'current' };
  } catch {
    return { state: 'offline' };
  } finally {
    clearTimeout(timer);
  }
}
