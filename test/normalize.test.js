import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIELDS, decodeEntities, fromCsvRow, parseWpDate, toRow } from '../src/metadata/normalize.js';
import { parseCsv } from '../src/lib/csv.js';
import { rowsToCsv } from '../src/lib/store.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/query_plugins.json', import.meta.url)));

test('parseWpDate reads wp.org GMT dates', () => {
  assert.equal(parseWpDate('2026-12-08 2:29pm GMT'), '2026-12-08T14:29:00Z');
  assert.equal(parseWpDate('2026-10-01 12:05am GMT'), '2026-10-01T00:05:00Z');
  assert.equal(parseWpDate('2019-06-10 12:30pm GMT'), '2019-06-10T12:30:00Z');
  assert.equal(parseWpDate('2020-01-02'), '2020-01-02T00:00:00Z');
  assert.equal(parseWpDate(''), null);
  assert.equal(parseWpDate(undefined), null);
});

test('decodeEntities handles named and numeric entities', () => {
  assert.equal(decodeEntities('Forms &amp; Fields'), 'Forms & Fields');
  assert.equal(decodeEntities('A &#8211; B &#x27;c&#x27;'), "A \u2013 B 'c'");
});

test('toRow keeps the Worker field names and types', () => {
  const row = toRow(fixture.plugins[1]);
  assert.deepEqual(Object.keys(row), FIELDS);
  assert.equal(row.name, 'Forms & Fields');
  assert.equal(row.homepage, null);
  assert.equal(row.found, true);
  assert.equal(row.closed, false);
  assert.equal(row.active_installs, 1000000);
  assert.equal(toRow(fixture.plugins[2]).requires_php, null, 'false becomes null');
  assert.equal(toRow(fixture.plugins[3]).tested, null, 'empty becomes null');
});

test('CSV round trip restores rows, with the formula guard on text', () => {
  const rows = fixture.plugins.slice(0, 7).map(toRow);
  rows[0] = { ...rows[0], name: '=HYPERLINK("x")' };
  const csv = rowsToCsv(rows);
  assert.match(csv, /"'=HYPERLINK\(""x""\)"/);
  const back = parseCsv(csv).map(fromCsvRow);
  assert.deepEqual(back, rows);
});
