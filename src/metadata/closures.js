// Closure detection. query_plugins lists open plugins only, so a plugin that
// was in last month's snapshot and is missing now is a candidate. Each
// candidate is confirmed with plugin_information, which answers a closed
// plugin with { error: "closed", closed_date, reason, reason_text }.

import { pool } from '../lib/http.js';

/**
 * Slugs in the previous snapshot that are not in the current crawl.
 *
 * @param {Iterable<string>} previous
 * @param {Iterable<string>} current
 * @returns {string[]} Sorted.
 */
export function missingSlugs(previous, current) {
  const now = new Set(current);
  return [...new Set(previous)].filter((s) => !now.has(s)).sort();
}

/**
 * Confirm candidates one by one (concurrency 2).
 *
 * @param {string[]} slugs
 * @param {(slug:string)=>Promise<object>} lookup pluginInfo
 * @returns {Promise<{closed:object[], recovered:object[], gone:string[], errors:string[]}>}
 *          recovered = open plugins the crawl missed (added back to the rows).
 */
export async function confirmClosures(slugs, lookup, { concurrency = 2 } = {}) {
  const out = { closed: [], recovered: [], gone: [], errors: [] };
  await pool(slugs, concurrency, async (slug) => {
    try {
      const res = await lookup(slug);
      if (res.state === 'closed') {
        out.closed.push(res.closed);
      } else if (res.state === 'open') {
        out.recovered.push(res.row);
      } else {
        out.gone.push(slug);
      }
    } catch {
      out.errors.push(slug);
    }
  });
  out.closed.sort((a, b) => a.slug.localeCompare(b.slug));
  out.recovered.sort((a, b) => a.slug.localeCompare(b.slug));
  out.gone.sort();
  out.errors.sort();
  return out;
}
