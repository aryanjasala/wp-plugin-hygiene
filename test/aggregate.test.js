import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { summarize, testedLag, wpMajorIndex } from '../src/metadata/aggregate.js';
import { toRow } from '../src/metadata/normalize.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/query_plugins.json', import.meta.url)));
const rows = [...new Map(fixture.plugins.map((p) => [p.slug, toRow(p)])).values()];
const now = new Date('2026-12-17T00:00:00Z');
const summary = summarize(rows, { now, currentMajor: '7.2', latest: '7.2', crawl: { reported: 8, pages: 1, duplicates: 1 } });
const bucket = (list, key) => list.find((b) => b.key === key);

test('major index counts releases across x.9 to (x+1).0', () => {
  assert.equal(wpMajorIndex('7.0') - wpMajorIndex('6.9'), 1);
  assert.equal(testedLag('6.9.1', '7.2'), 3);
  assert.equal(testedLag('7.3', '7.2'), 0, 'newer than current counts as current');
  assert.equal(testedLag('', '7.2'), null);
  assert.equal(testedLag('trunk', '7.2'), null);
});

test('totals and installs bands', () => {
  assert.equal(summary.headline.plugins, 7);
  assert.equal(summary.headline.active_installs, 10000000 + 1000000 + 300000 + 0 + 20000 + 5000 + 300000);
  assert.equal(bucket(summary.installs, 'lt_10').plugins, 1);
  assert.equal(bucket(summary.installs, '100k').plugins, 2);
  assert.equal(bucket(summary.installs, '1m').plugins, 2);
  assert.equal(summary.installs.reduce((s, b) => s + b.plugins, 0), 7);
});

test('time since last update, by plugins and by installs', () => {
  const age = summary.last_updated.buckets;
  assert.equal(bucket(age, 'lt_3m').plugins, 2); // big-builder (9 d), forms-fields (77 d)
  assert.equal(bucket(age, '3m_1y').plugins, 1); // cache-pal (119 d)
  assert.equal(bucket(age, '1y_2y').plugins, 1); // tiny-helper (392 d)
  assert.equal(bucket(age, 'gt_2y').plugins, 3); // old-gallery, stale-widget, legacy-seo (929 d)
  const total = summary.headline.active_installs;
  assert.equal(bucket(age, 'gt_2y').share_installs, Math.round(((300000 + 300000 + 20000) / total) * 1e4) / 1e4);
  assert.equal(summary.headline.not_updated_2y.plugins, 3);
});

test('tested-up-to lag', () => {
  const lag = summary.tested_lag.buckets;
  assert.equal(bucket(lag, '0').plugins, 2); // 7.2, 7.3
  assert.equal(bucket(lag, '1').plugins, 1); // 7.1.1
  assert.equal(bucket(lag, '6_10').plugins, 0);
  assert.equal(bucket(lag, 'gt_10').plugins, 3); // 6.0 = 12 behind, 5.2 = 20, 4.9 = 23
  assert.equal(bucket(lag, 'unknown').plugins, 1);
  assert.equal(lag.reduce((s, b) => s + b.plugins, 0), 7);
});

test('requires_php and requires bands', () => {
  const php = summary.requires_php.buckets;
  assert.equal(bucket(php, 'none').plugins, 2);
  assert.equal(bucket(php, 'lt_7').plugins, 1);
  assert.equal(bucket(php, '7_0_7_3').plugins, 1);
  assert.equal(bucket(php, '7_4').plugins, 1);
  assert.equal(bucket(php, '8_0').plugins, 1);
  assert.equal(bucket(php, 'ge_8_3').plugins, 1);
  assert.equal(summary.requires_php.versions['7.4'], 1);
  const wp = summary.requires_wp.buckets;
  assert.equal(bucket(wp, 'lt_5').plugins, 2);
  assert.equal(bucket(wp, '5').plugins, 1);
  assert.equal(bucket(wp, '6_0_6_4').plugins, 1);
  assert.equal(bucket(wp, '6_5_6_9').plugins, 2);
  assert.equal(bucket(wp, 'none').plugins, 1);
});

test('support resolution only counts plugins with 5 or more threads', () => {
  assert.equal(summary.support.plugins_with_min_threads, 4);
  const res = summary.support.buckets;
  assert.equal(bucket(res, '0').plugins, 1); // legacy-seo 0/6
  assert.equal(bucket(res, '50_74').plugins, 2); // 39/56 = 0.696, 4/8 = 0.5
  assert.equal(bucket(res, '100').plugins, 1);
  assert.equal(summary.support.median_resolution, Math.round(((0.5 + 39 / 56) / 2) * 1e4) / 1e4);
});

test('ratings, added per year', () => {
  const r = summary.ratings.buckets;
  assert.equal(bucket(r, 'none').plugins, 1);
  assert.equal(bucket(r, 'lt_2').plugins, 1); // 30 = 1.5 stars
  assert.equal(bucket(r, '45_5').plugins, 2); // 90, 100
  assert.equal(summary.added_per_year['2016'], 1);
  assert.equal(Object.values(summary.added_per_year).reduce((a, b) => a + b, 0), 7);
});

test('most installed not updated in 2+ years, sorted by installs then slug', () => {
  const top = summary.most_installed_not_updated_2y;
  assert.deepEqual(
    top.map((p) => p.slug),
    ['old-gallery', 'stale-widget', 'legacy-seo']
  );
  assert.equal(top[0].url, 'https://wordpress.org/plugins/old-gallery/');
  assert.equal(summarize(rows, { now, currentMajor: '7.2', topN: 1 }).most_installed_not_updated_2y.length, 1);
});

test('closures are off on the first snapshot and counted by reason later', () => {
  assert.equal(summary.closures.available, false);
  assert.equal(summary.headline.closed_since_previous, null);
  const later = summarize(rows, {
    now,
    currentMajor: '7.2',
    previous: summary,
    closures: {
      previous_snapshot: '2026-11',
      candidates: 3,
      closed: [
        { slug: 'a', reason: 'author-request', reason_text: 'Author Request' },
        { slug: 'b', reason: 'guideline-violation', reason_text: 'Guideline Violation' },
        { slug: 'c', reason: 'author-request', reason_text: 'Author Request' },
      ],
      gone: [],
      errors: [],
    },
  });
  assert.equal(later.closures.closed, 3);
  assert.equal(later.closures.by_reason['author-request'].plugins, 2);
  assert.equal(later.headline.closed_since_previous, 3);
  assert.equal(later.changes.plugins, 0);
});

test('summary carries provenance', () => {
  assert.equal(summary.tier, 'metadata');
  assert.equal(summary.generated_at, '2026-12-17T00:00:00Z');
  assert.equal(summary.snapshot, '2026-12');
  assert.equal(summary.licence.data, 'CC BY 4.0');
  assert.equal(summary.wordpress.current_major, '7.2');
});
