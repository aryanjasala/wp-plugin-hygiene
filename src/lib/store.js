// Reading and writing monthly snapshots under data/<YYYY-MM>/.

import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { parseCsv, toCsv } from './csv.js';
import { FIELDS, TEXT_FIELDS, fromCsvRow } from '../metadata/normalize.js';

const MONTH = /^\d{4}-\d{2}$/;

/** Snapshot folders, oldest first. */
export async function listSnapshots(dataDir) {
  if (!existsSync(dataDir)) {
    return [];
  }
  return (await readdir(dataDir, { withFileTypes: true }))
    .filter((d) => d.isDirectory() && MONTH.test(d.name))
    .map((d) => d.name)
    .sort();
}

export function rowsToCsv(rows) {
  return toCsv(FIELDS, rows, TEXT_FIELDS);
}

export async function readRows(dir) {
  const gz = join(dir, 'plugins.csv.gz');
  const text = existsSync(gz) ? gunzipSync(await readFile(gz)).toString('utf8') : await readFile(join(dir, 'plugins.csv'), 'utf8');
  return parseCsv(text).map(fromCsvRow);
}

export async function readJson(file, fallback = null) {
  return existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) : fallback;
}

export async function writeSnapshot(dir, { summary, rows, closures }) {
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
  await writeFile(join(dir, 'plugins.csv.gz'), gzipSync(rowsToCsv(rows), { level: 9 }));
  if (closures) {
    await writeFile(join(dir, 'closed.json'), JSON.stringify(closures, null, 2) + '\n');
  }
}
