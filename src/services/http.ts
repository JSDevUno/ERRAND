/** Free servers sometimes accept a request and never answer it. */
const TIMEOUT_MS = 6000;

/** Free map servers ask every app to say who is calling. */
const HEADERS = { 'User-Agent': 'E-Lakad/1.1 (https://github.com/JSDevUno/ERRAND)' };

/** Data from a map server. Throws when it is slow, down, or refuses. */
export async function getJson(url: string, fetcher: typeof fetch = fetch): Promise<unknown> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const response = await fetcher(url, { headers: HEADERS, signal: abort.signal });
    if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}
