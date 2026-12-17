// Pure aggregation: rows in, summary.json out. No I/O, no clock: the caller
// passes `now`, so tests are deterministic.

export const SCHEMA_VERSION = 1;

const DAY = 86400000;

/** Age bands for "time since last update", in days. */
export const AGE_BANDS = [
  { key: 'lt_3m', label: 'Under 3 months', max: 91 },
  { key: '3m_1y', label: '3 to 12 months', max: 365 },
  { key: '1y_2y', label: '1 to 2 years', max: 730 },
  { key: 'gt_2y', label: '2 years or more', max: Infinity },
];

/** Active-install bands. wp.org reports installs rounded down; under 10 shows as 0. */
export const INSTALL_BANDS = [
  { key: 'lt_10', label: 'Fewer than 10', min: 0 },
  { key: '10', label: '10 to 99', min: 10 },
  { key: '100', label: '100 to 999', min: 100 },
  { key: '1k', label: '1,000 to 9,999', min: 1000 },
  { key: '10k', label: '10,000 to 99,999', min: 10000 },
  { key: '100k', label: '100,000 to 999,999', min: 100000 },
  { key: '1m', label: '1 million or more', min: 1000000 },
];

/** Support resolution bands (plugins with at least MIN_THREADS threads). */
export const MIN_THREADS = 5;
export const RESOLUTION_BANDS = [
  { key: '0', label: 'None resolved', test: (r) => r === 0 },
  { key: '1_24', label: '1 to 24%', test: (r) => r > 0 && r < 0.25 },
  { key: '25_49', label: '25 to 49%', test: (r) => r >= 0.25 && r < 0.5 },
  { key: '50_74', label: '50 to 74%', test: (r) => r >= 0.5 && r < 0.75 },
  { key: '75_99', label: '75 to 99%', test: (r) => r >= 0.75 && r < 1 },
  { key: '100', label: 'All resolved', test: (r) => r >= 1 },
];

/** Rating bands in stars (wp.org rating is 0 to 100; stars = rating / 20). */
export const RATING_BANDS = [
  { key: 'none', label: 'No ratings' },
  { key: 'lt_2', label: 'Under 2 stars', max: 2 },
  { key: '2_3', label: '2 to 2.9', max: 3 },
  { key: '3_4', label: '3 to 3.9', max: 4 },
  { key: '4_45', label: '4 to 4.4', max: 4.5 },
  { key: '45_5', label: '4.5 to 5', max: Infinity },
];

/** requires_php bands, by major.minor. */
export const PHP_BANDS = [
  { key: 'none', label: 'Not set' },
  { key: 'lt_7', label: '5.x', test: (v) => v < 700 },
  { key: '7_0_7_3', label: '7.0 to 7.3', test: (v) => v >= 700 && v < 704 },
  { key: '7_4', label: '7.4', test: (v) => v === 704 },
  { key: '8_0', label: '8.0', test: (v) => v === 800 },
  { key: '8_1', label: '8.1', test: (v) => v === 801 },
  { key: '8_2', label: '8.2', test: (v) => v === 802 },
  { key: 'ge_8_3', label: '8.3 or newer', test: (v) => v >= 803 },
];

/** requires (minimum WordPress) bands, by major index (major * 10 + minor). */
export const WP_BANDS = [
  { key: 'none', label: 'Not set' },
  { key: 'lt_5', label: 'Older than 5.0', test: (i) => i < 50 },
  { key: '5', label: '5.x', test: (i) => i >= 50 && i < 60 },
  { key: '6_0_6_4', label: '6.0 to 6.4', test: (i) => i >= 60 && i < 65 },
  { key: '6_5_6_9', label: '6.5 to 6.9', test: (i) => i >= 65 && i < 70 },
  { key: 'ge_7', label: '7.0 or newer', test: (i) => i >= 70 },
];

/**
 * "x.y[.z]" to { major, minor } or null.
 */
export function parseVersion(v) {
  const m = String(v ?? '').trim().match(/^(\d+)\.(\d+)/);
  if (!m) {
    const whole = String(v ?? '').trim().match(/^(\d+)$/);
    return whole ? { major: Number(whole[1]), minor: 0 } : null;
  }
  return { major: Number(m[1]), minor: Number(m[2]) };
}

/**
 * WordPress majors go x.0 to x.9, then (x+1).0, so major * 10 + minor counts
 * releases. Returns null for anything that does not look like a version.
 */
export function wpMajorIndex(v) {
  const p = parseVersion(v);
  if (!p || p.minor > 9 || p.major < 1 || p.major > 20) {
    return null;
  }
  return p.major * 10 + p.minor;
}

/**
 * Majors between a plugin's "tested up to" and the current major.
 * 0 = current or newer; null = missing or unreadable.
 */
export function testedLag(tested, currentMajor) {
  const t = wpMajorIndex(tested);
  const c = wpMajorIndex(currentMajor);
  if (t === null || c === null) {
    return null;
  }
  return Math.max(0, c - t);
}

export const LAG_BANDS = [
  { key: '0', label: 'Current major or newer', test: (l) => l === 0 },
  { key: '1', label: '1 major behind', test: (l) => l === 1 },
  { key: '2', label: '2 majors behind', test: (l) => l === 2 },
  { key: '3_5', label: '3 to 5 majors behind', test: (l) => l >= 3 && l <= 5 },
  { key: '6_10', label: '6 to 10 majors behind', test: (l) => l >= 6 && l <= 10 },
  { key: 'gt_10', label: 'More than 10 majors behind', test: (l) => l > 10 },
  { key: 'unknown', label: 'Not set or unreadable', test: (l) => l === null },
];

const round = (n, d = 4) => Math.round(n * 10 ** d) / 10 ** d;
const share = (part, whole) => (whole > 0 ? round(part / whole) : 0);

function ageDays(row, now) {
  if (!row.last_updated) {
    return null;
  }
  const t = Date.parse(row.last_updated);
  return Number.isNaN(t) ? null : Math.max(0, (now.getTime() - t) / DAY);
}

function ageBand(days) {
  if (days === null) {
    return null;
  }
  return AGE_BANDS.find((b) => days < b.max).key;
}

function installBand(n) {
  let key = INSTALL_BANDS[0].key;
  for (const b of INSTALL_BANDS) {
    if (n >= b.min) {
      key = b.key;
    }
  }
  return key;
}

function ratingBand(row) {
  if (!row.num_ratings) {
    return 'none';
  }
  const stars = row.rating / 20;
  return RATING_BANDS.slice(1).find((b) => stars < b.max).key;
}

function phpBand(v) {
  const p = parseVersion(v);
  if (!p) {
    return 'none';
  }
  const n = p.major * 100 + Math.min(p.minor, 99);
  return PHP_BANDS.slice(1).find((b) => b.test(n))?.key ?? 'none';
}

function wpBand(v) {
  const i = wpMajorIndex(v);
  if (i === null) {
    return 'none';
  }
  return WP_BANDS.slice(1).find((b) => b.test(i))?.key ?? 'none';
}

/** Counter keyed by band, with plugin and install totals. */
function tally(bands, rows, keyOf) {
  const totals = Object.fromEntries(bands.map((b) => [b.key, { plugins: 0, installs: 0 }]));
  for (const row of rows) {
    const key = keyOf(row);
    if (key !== null && totals[key]) {
      totals[key].plugins++;
      totals[key].installs += row.active_installs;
    }
  }
  const plugins = rows.length;
  const installs = rows.reduce((s, r) => s + r.active_installs, 0);
  return bands.map((b) => ({
    key: b.key,
    label: b.label,
    plugins: totals[b.key].plugins,
    share_plugins: share(totals[b.key].plugins, plugins),
    installs: totals[b.key].installs,
    share_installs: share(totals[b.key].installs, installs),
  }));
}

function versionCounts(rows, field) {
  const counts = {};
  for (const row of rows) {
    const p = parseVersion(row[field]);
    const key = p ? `${p.major}.${p.minor}` : 'none';
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return Object.fromEntries(
    Object.entries(counts).sort(([a], [b]) => {
      if (a === 'none') return -1;
      if (b === 'none') return 1;
      const pa = parseVersion(a);
      const pb = parseVersion(b);
      return pa.major - pb.major || pa.minor - pb.minor;
    })
  );
}

function median(values) {
  if (!values.length) {
    return null;
  }
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * Build summary.json.
 *
 * @param {object[]} rows Normalized open-plugin rows.
 * @param {object} ctx
 * @param {Date} ctx.now
 * @param {string} ctx.currentMajor e.g. "7.2"
 * @param {string} [ctx.latest] latest release e.g. "7.2.1"
 * @param {string} [ctx.snapshot] "YYYY-MM"
 * @param {object} [ctx.crawl] { reported, pages, duplicates, recovered }
 * @param {object|null} [ctx.closures] { previous_snapshot, candidates, closed:[], gone:[], errors:[] } or null on the first run
 * @param {object|null} [ctx.previous] previous summary.json, for changes
 * @param {number} [ctx.topN=25]
 */
export function summarize(rows, ctx) {
  const { now, currentMajor, latest = currentMajor, snapshot = now.toISOString().slice(0, 7), crawl = {}, closures = null, previous = null, topN = 25 } = ctx;

  const plugins = rows.length;
  const installs = rows.reduce((s, r) => s + r.active_installs, 0);
  const ages = new Map(rows.map((r) => [r.slug, ageDays(r, now)]));

  const age = tally(AGE_BANDS, rows, (r) => ageBand(ages.get(r.slug)));
  const lag = tally(LAG_BANDS, rows, (r) => LAG_BANDS.find((b) => b.test(testedLag(r.tested, currentMajor))).key);

  const supported = rows.filter((r) => r.support_threads >= MIN_THREADS);
  const rates = supported.map((r) => Math.min(1, r.support_threads_resolved / r.support_threads));
  const resolution = RESOLUTION_BANDS.map((b) => {
    const n = rates.filter((rate) => b.test(rate)).length;
    return { key: b.key, label: b.label, plugins: n, share_plugins: share(n, supported.length) };
  });
  const threads = rows.reduce((s, r) => s + r.support_threads, 0);
  const resolved = rows.reduce((s, r) => s + Math.min(r.support_threads_resolved, r.support_threads), 0);

  const added = {};
  for (const r of rows) {
    if (r.added) {
      const y = r.added.slice(0, 4);
      added[y] = (added[y] ?? 0) + 1;
    }
  }

  const stale = rows
    .filter((r) => {
      const d = ages.get(r.slug);
      return d !== null && d >= 730;
    })
    .sort((a, b) => b.active_installs - a.active_installs || a.slug.localeCompare(b.slug))
    .slice(0, topN)
    .map((r) => ({
      slug: r.slug,
      name: r.name,
      active_installs: r.active_installs,
      last_updated: r.last_updated,
      tested: r.tested,
      url: `https://wordpress.org/plugins/${r.slug}/`,
    }));

  const pick = (list, key) => list.find((b) => b.key === key);
  const sumKeys = (list, keys, field) => round(keys.reduce((s, k) => s + pick(list, k)[field], 0));

  const headline = {
    plugins,
    active_installs: installs,
    updated_within_1y: { share_plugins: sumKeys(age, ['lt_3m', '3m_1y'], 'share_plugins'), share_installs: sumKeys(age, ['lt_3m', '3m_1y'], 'share_installs') },
    not_updated_2y: { plugins: pick(age, 'gt_2y').plugins, share_plugins: pick(age, 'gt_2y').share_plugins, share_installs: pick(age, 'gt_2y').share_installs },
    tested_current_major: { share_plugins: pick(lag, '0').share_plugins, share_installs: pick(lag, '0').share_installs },
    tested_3plus_behind: {
      share_plugins: sumKeys(lag, ['3_5', '6_10', 'gt_10'], 'share_plugins'),
      share_installs: sumKeys(lag, ['3_5', '6_10', 'gt_10'], 'share_installs'),
    },
    fewer_than_10_installs: { plugins: rows.filter((r) => r.active_installs < 10).length, share_plugins: share(rows.filter((r) => r.active_installs < 10).length, plugins) },
    support_resolution_overall: share(resolved, threads),
    closed_since_previous: closures ? closures.closed.length : null,
  };

  let changes = null;
  if (previous?.headline) {
    const p = previous.headline;
    changes = {
      previous_snapshot: previous.snapshot ?? null,
      plugins: plugins - (p.plugins ?? 0),
      not_updated_2y_share_plugins: round(headline.not_updated_2y.share_plugins - (p.not_updated_2y?.share_plugins ?? 0)),
      tested_current_major_share_plugins: round(headline.tested_current_major.share_plugins - (p.tested_current_major?.share_plugins ?? 0)),
    };
  }

  const reasons = {};
  for (const c of closures?.closed ?? []) {
    const key = c.reason || 'unknown';
    reasons[key] = reasons[key] ?? { label: c.reason_text || key, plugins: 0 };
    reasons[key].plugins++;
  }

  return {
    schema: SCHEMA_VERSION,
    tier: 'metadata',
    snapshot,
    generated_at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'),
    source: {
      plugins: 'https://api.wordpress.org/plugins/info/1.2/?action=query_plugins',
      closures: 'https://api.wordpress.org/plugins/info/1.2/?action=plugin_information',
      core: 'https://api.wordpress.org/core/version-check/1.7/',
      method: 'https://github.com/aryanjasala/wp-plugin-hygiene#method',
    },
    licence: {
      data: 'CC BY 4.0',
      data_url: 'https://creativecommons.org/licenses/by/4.0/',
      code: 'GPL-2.0-or-later',
      attribution: 'wp-plugin-hygiene by Aryan Jasala (aryanx.in), from WordPress.org plugin directory data',
    },
    wordpress: { latest, current_major: currentMajor },
    crawl: {
      reported_by_api: crawl.reported ?? null,
      pages: crawl.pages ?? null,
      order: crawl.browse ?? 'updated',
      duplicates_dropped: crawl.duplicates ?? null,
      added_by_reread: crawl.topped_up ?? 0,
      recovered_by_lookup: crawl.recovered ?? 0,
      plugins_in_snapshot: plugins,
    },
    headline,
    changes,
    installs: tally(INSTALL_BANDS, rows, (r) => installBand(r.active_installs)),
    last_updated: { bands_days: { lt_3m: '< 91', '3m_1y': '91 to 364', '1y_2y': '365 to 729', gt_2y: '>= 730' }, buckets: age },
    tested_lag: { current_major: currentMajor, buckets: lag },
    requires_php: { buckets: tally(PHP_BANDS, rows, (r) => phpBand(r.requires_php)), versions: versionCounts(rows, 'requires_php') },
    requires_wp: { buckets: tally(WP_BANDS, rows, (r) => wpBand(r.requires)), versions: versionCounts(rows, 'requires') },
    support: {
      note: 'support_threads counts threads opened in the last two months on the plugin forum, as wp.org reports it.',
      min_threads: MIN_THREADS,
      plugins_with_min_threads: supported.length,
      threads_total: threads,
      resolved_total: resolved,
      median_resolution: median(rates) === null ? null : round(median(rates)),
      buckets: resolution,
    },
    ratings: {
      rated_plugins: rows.filter((r) => r.num_ratings > 0).length,
      buckets: tally(RATING_BANDS, rows, ratingBand),
    },
    added_per_year: Object.fromEntries(Object.entries(added).sort(([a], [b]) => a.localeCompare(b))),
    closures: closures
      ? {
          available: true,
          previous_snapshot: closures.previous_snapshot,
          candidates: closures.candidates,
          closed: closures.closed.length,
          removed_without_closure_notice: closures.gone.length,
          lookup_errors: closures.errors.length,
          by_reason: reasons,
        }
      : { available: false, note: 'Closure tracking starts with the second monthly snapshot (it diffs against the previous month).' },
    most_installed_not_updated_2y: stale,
  };
}
