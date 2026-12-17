#!/usr/bin/env node
// Take this month's snapshot: crawl wp.org, detect closures against the
// previous snapshot, aggregate, write data/<YYYY-MM>/.
//
//   node bin/snapshot.js [--data data] [--concurrency 2]

import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { coreVersion, crawlPlugins, pluginInfo } from '../src/metadata/fetch.js';
import { confirmClosures, missingSlugs } from '../src/metadata/closures.js';
import { summarize } from '../src/metadata/aggregate.js';
import { listSnapshots, readJson, readRows, writeSnapshot } from '../src/lib/store.js';

const { values } = parseArgs({
  options: {
    data: { type: 'string', default: 'data' },
    concurrency: { type: 'string', default: '2' },
    'max-lookups': { type: 'string', default: '5000' },
  },
});

const log = (msg) => console.log(msg);
const concurrency = Math.max(1, Math.min(2, Number(values.concurrency) || 2));
const now = new Date();
const snapshot = now.toISOString().slice(0, 7);

const core = await coreVersion();
log(`WordPress ${core.latest} (major ${core.major})`);

const crawl = await crawlPlugins({ concurrency, log });
let rows = crawl.rows;
log(`crawled ${rows.length} unique plugins (${crawl.duplicates} duplicates dropped, API reported ${crawl.reported})`);

// A crawl that came back far short of what the API reports is not published.
if (rows.length < crawl.reported * 0.95) {
  console.error(`Crawl incomplete: ${rows.length} of ${crawl.reported}. Not writing a snapshot.`);
  process.exit(1);
}

const earlier = (await listSnapshots(values.data)).filter((s) => s < snapshot);
const prevName = earlier.at(-1) ?? null;
let closures = null;
let previous = null;
let recovered = 0;

if (prevName) {
  const prevDir = join(values.data, prevName);
  previous = await readJson(join(prevDir, 'summary.json'));
  const prevRows = await readRows(prevDir);
  const candidates = missingSlugs(
    prevRows.map((r) => r.slug),
    rows.map((r) => r.slug)
  );
  const limit = Number(values['max-lookups']) || 5000;
  log(`${candidates.length} plugins in ${prevName} are missing now; checking ${Math.min(limit, candidates.length)}`);
  const checked = await confirmClosures(candidates.slice(0, limit), pluginInfo, { concurrency });
  recovered = checked.recovered.length;
  rows = rows.concat(checked.recovered);
  closures = {
    snapshot,
    previous_snapshot: prevName,
    candidates: candidates.length,
    unchecked: candidates.slice(limit),
    closed: checked.closed,
    gone: checked.gone,
    errors: checked.errors,
    recovered: checked.recovered.map((r) => r.slug),
  };
  log(`closed ${checked.closed.length}, gone ${checked.gone.length}, recovered ${recovered}, errors ${checked.errors.length}`);
}

rows.sort((a, b) => a.slug.localeCompare(b.slug));

const summary = summarize(rows, {
  now,
  currentMajor: core.major,
  latest: core.latest,
  snapshot,
  crawl: { ...crawl, recovered },
  closures,
  previous,
});

await writeSnapshot(join(values.data, snapshot), { summary, rows, closures });
log(`wrote ${join(values.data, snapshot)}: ${rows.length} plugins`);
