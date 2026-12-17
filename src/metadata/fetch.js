// Metadata tier: everything here comes from the public wp.org API.

import { getJson, pool } from '../lib/http.js';
import { toRow } from './normalize.js';

const INFO = 'https://api.wordpress.org/plugins/info/1.2/';

// query_plugins returns every field below by default; these heavy ones are
// switched off to keep each page small. Verified against the live API.
const OFF = [
  'description',
  'short_description',
  'sections',
  'icons',
  'banners',
  'screenshots',
  'tags',
  'ratings',
  'versions',
  'downloaded',
  'donate_link',
  'download_link',
  'contributors',
  'author_profile',
  'requires_plugins',
];

function fieldsQuery() {
  return OFF.map((f) => `request[fields][${f}]=0`).join('&');
}

export function queryUrl(page, perPage = 250, browse = '') {
  const order = browse ? `&request[browse]=${encodeURIComponent(browse)}` : '';
  return `${INFO}?action=query_plugins${order}&request[per_page]=${perPage}&request[page]=${page}&${fieldsQuery()}`;
}

export function infoUrl(slug) {
  return `${INFO}?action=plugin_information&request[slug]=${encodeURIComponent(slug)}&${fieldsQuery()}`;
}

/**
 * Page through query_plugins. The API lists open plugins only.
 *
 * Order matters. The default and "popular" orders sort by installs, which
 * has huge ties (tens of thousands of plugins at 0), and the pages are not
 * stable across ties: a full crawl in that order returned 25% duplicates.
 * Those orders also leave out the newest plugins. "updated" sorts by a
 * near-unique timestamp and lists the whole open directory. A plugin
 * updated during the crawl jumps to page 1, so the first pages are read
 * again at the end until a page brings nothing new.
 *
 * @param {object} [opts]
 * @param {number} [opts.concurrency=2]
 * @param {number} [opts.perPage=250]
 * @param {string} [opts.browse='updated']
 * @param {number} [opts.topUpPages=10]
 * @param {(msg:string)=>void} [opts.log]
 * @returns {Promise<{rows:object[], reported:number, pages:number, duplicates:number, topped_up:number}>}
 */
export async function crawlPlugins({ concurrency = 2, perPage = 250, browse = 'updated', topUpPages = 10, log = () => {} } = {}) {
  const first = await getJson(queryUrl(1, perPage, browse));
  const pages = Number(first.body?.info?.pages) || 1;
  const reported = Number(first.body?.info?.results) || 0;
  log(`query_plugins${browse ? ` (browse=${browse})` : ''}: ${reported} plugins on ${pages} pages`);

  const rest = Array.from({ length: pages - 1 }, (_, i) => i + 2);
  let done = 1;
  const bodies = await pool(rest, concurrency, async (page) => {
    const res = await getJson(queryUrl(page, perPage, browse));
    done++;
    if (done % 25 === 0 || done === pages) {
      log(`  page ${done}/${pages}`);
    }
    return res.body;
  });

  const bySlug = new Map();
  let duplicates = 0;
  const add = (body) => {
    let added = 0;
    for (const p of body?.plugins ?? []) {
      if (!p || !p.slug) {
        continue;
      }
      if (bySlug.has(p.slug)) {
        duplicates++;
        continue;
      }
      bySlug.set(p.slug, toRow(p));
      added++;
    }
    return added;
  };
  for (const body of [first.body, ...bodies]) {
    add(body);
  }

  const before = bySlug.size;
  for (let page = 1; page <= Math.min(topUpPages, pages); page++) {
    const { body } = await getJson(queryUrl(page, perPage, browse));
    const dupesBefore = duplicates;
    const added = add(body);
    duplicates = dupesBefore; // re-reads are expected to overlap
    if (added === 0 && page > 1) {
      break;
    }
  }
  const toppedUp = bySlug.size - before;
  if (toppedUp) {
    log(`  ${toppedUp} plugins added by re-reading the first pages`);
  }

  return { rows: [...bySlug.values()], reported, pages, duplicates, topped_up: toppedUp, browse };
}

/**
 * plugin_information for one slug.
 *
 * @returns {Promise<{state:'open', row:object}|{state:'closed', closed:object}|{state:'gone'}>}
 */
export async function pluginInfo(slug) {
  const { status, body } = await getJson(infoUrl(slug), { okStatus: [200, 404] });
  if (status === 200 && body && body.slug) {
    return { state: 'open', row: toRow(body) };
  }
  if (body && (body.closed === true || body.error === 'closed')) {
    return {
      state: 'closed',
      closed: {
        slug,
        name: body.name ?? null,
        closed_date: body.closed_date ?? null,
        reason: body.reason ?? null,
        reason_text: body.reason_text ?? null,
      },
    };
  }
  return { state: 'gone' };
}

/**
 * The current WordPress release and major, from core/version-check/1.7.
 *
 * @returns {Promise<{latest:string, major:string}>}
 */
export async function coreVersion() {
  const { body } = await getJson('https://api.wordpress.org/core/version-check/1.7/');
  const latest = String(body?.offers?.[0]?.current ?? body?.offers?.[0]?.version ?? '');
  const m = latest.match(/^(\d+)\.(\d+)/);
  if (!m) {
    throw new Error(`Unexpected core version-check answer: ${latest}`);
  }
  return { latest, major: `${m[1]}.${m[2]}` };
}
