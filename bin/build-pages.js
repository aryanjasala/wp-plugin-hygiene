#!/usr/bin/env node
// Build the GitHub Pages site: every snapshot as committed, plus
// data/latest/{summary.json, plugins.csv, plugins.min.json} from the newest
// one and data/index.json listing the snapshots.
//
//   node bin/build-pages.js [--data data] [--out _site]

import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { listSnapshots, readJson, readRows, rowsToCsv } from '../src/lib/store.js';

const { values } = parseArgs({
  options: {
    data: { type: 'string', default: 'data' },
    out: { type: 'string', default: '_site' },
  },
});

const snapshots = await listSnapshots(values.data);
if (!snapshots.length) {
  console.error('No snapshots in ' + values.data);
  process.exit(1);
}

const out = values.out;
await rm(out, { recursive: true, force: true });
await mkdir(join(out, 'data', 'latest'), { recursive: true });
await cp(values.data, join(out, 'data'), { recursive: true });

const newest = snapshots.at(-1);
const dir = join(values.data, newest);
const summary = await readJson(join(dir, 'summary.json'));
const rows = await readRows(dir);
const latest = join(out, 'data', 'latest');

await writeFile(join(latest, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
await writeFile(join(latest, 'plugins.csv'), rowsToCsv(rows));
await writeFile(join(latest, 'plugins.min.json'), JSON.stringify(rows));

const index = [];
for (const name of snapshots) {
  const s = await readJson(join(values.data, name, 'summary.json'));
  index.push({
    snapshot: name,
    generated_at: s?.generated_at ?? null,
    plugins: s?.headline?.plugins ?? null,
    summary: `data/${name}/summary.json`,
    plugins_csv_gz: `data/${name}/plugins.csv.gz`,
  });
}
await writeFile(join(out, 'data', 'index.json'), JSON.stringify({ latest: newest, snapshots: index }, null, 2) + '\n');
await writeFile(join(out, '.nojekyll'), '');

const base = 'https://aryanjasala.github.io/wp-plugin-hygiene/';
const links = [
  ['data/latest/summary.json', 'Summary: headline numbers and distributions (JSON)'],
  ['data/latest/plugins.csv', 'Every open plugin, one row each (CSV)'],
  ['data/latest/plugins.min.json', 'Every open plugin, one row each (JSON)'],
  ['data/index.json', 'All monthly snapshots'],
];
await writeFile(
  join(out, 'index.html'),
  `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>wp-plugin-hygiene data</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:40rem;margin:2rem auto;padding:0 1rem}</style>
<h1>wp-plugin-hygiene data</h1>
<p>Monthly health data for the WordPress.org plugin directory. Latest snapshot: ${newest}, ${summary.headline.plugins.toLocaleString('en')} plugins.</p>
<ul>
${links.map(([href, text]) => `<li><a href="${base}${href}">${text}</a></li>`).join('\n')}
</ul>
<p>Data: CC BY 4.0. Code and method: <a href="https://github.com/aryanjasala/wp-plugin-hygiene">github.com/aryanjasala/wp-plugin-hygiene</a>. Report: <a href="https://aryanx.in/reports/wordpress-plugin-health/">aryanx.in/reports/wordpress-plugin-health</a>.</p>
</html>
`
);

console.log(`built ${out} from ${newest}: ${rows.length} rows`);
