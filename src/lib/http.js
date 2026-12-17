// Polite JSON fetching: one descriptive User-Agent, a timeout, and retries
// with exponential backoff on network errors, 429 and 5xx.

export const USER_AGENT = 'wp-plugin-hygiene/1.0 (+https://github.com/aryanjasala/wp-plugin-hygiene)';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Fetch a URL and parse JSON.
 *
 * @param {string} url
 * @param {object} [opts]
 * @param {number} [opts.retries=6]     Attempts after the first one.
 * @param {number} [opts.timeoutMs=60000]
 * @param {number[]} [opts.okStatus=[200]] Statuses whose body is returned as is
 *        (plugin_information answers 404 with a JSON error object).
 * @returns {Promise<{status:number, body:any}>}
 */
export async function getJson(url, { retries = 6, timeoutMs = 60000, okStatus = [200] } = {}) {
  let lastError;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (okStatus.includes(res.status)) {
        return { status: res.status, body: await res.json() };
      }

      lastError = new Error(`HTTP ${res.status} for ${url}`);
      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable) {
        throw Object.assign(lastError, { fatal: true });
      }

      const retryAfter = Number(res.headers.get('retry-after'));
      if (attempt < retries) {
        await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : backoff(attempt));
      }
    } catch (err) {
      if (err.fatal) {
        throw err;
      }
      lastError = err;
      if (attempt < retries) {
        await sleep(backoff(attempt));
      }
    }
  }

  throw lastError;
}

function backoff(attempt) {
  return Math.min(60000, 1000 * 2 ** attempt) + Math.floor(Math.random() * 500);
}

/**
 * Run an async worker over items with a fixed concurrency, keeping order.
 *
 * @template T, R
 * @param {T[]} items
 * @param {number} concurrency
 * @param {(item: T, index: number) => Promise<R>} worker
 * @returns {Promise<R[]>}
 */
export async function pool(items, concurrency, worker) {
  const results = new Array(items.length);
  let next = 0;

  const run = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await worker(items[i], i);
    }
  };

  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, items.length)) }, run));
  return results;
}
