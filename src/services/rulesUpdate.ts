import { parseRules } from '@/rules/rules';
import { type BaseRules, FORMAT } from '@/rules/schema';

/** The public copy anyone can read. Only the repo owner can change it. */
const URL = 'https://raw.githubusercontent.com/JSDevUno/ERRAND/main/rules.json';
const TIMEOUT_MS = 10_000;
const MAX_LENGTH = 1_000_000;

export type RulesUpdate =
  { state: 'newer'; rules: BaseRules; text: string } | { state: 'current' | 'offline' | 'damaged' };

/** A file made for an older or newer app is not damaged. It is just not for this one. */
const isOtherFormat = (text: string): boolean => {
  const format = /^\s*\{\s*"format"\s*:\s*(\d+)/.exec(text)?.[1];
  return format !== undefined && Number(format) !== FORMAT;
};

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
    if (isOtherFormat(text)) return { state: 'current' };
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
