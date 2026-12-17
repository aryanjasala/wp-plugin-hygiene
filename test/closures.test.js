import { test } from 'node:test';
import assert from 'node:assert/strict';
import { confirmClosures, missingSlugs } from '../src/metadata/closures.js';

test('missingSlugs lists what disappeared', () => {
  assert.deepEqual(missingSlugs(['a', 'b', 'c', 'c'], ['a', 'd']), ['b', 'c']);
});

test('confirmClosures sorts lookups into closed, recovered, gone and errors', async () => {
  const answers = {
    shut: { state: 'closed', closed: { slug: 'shut', name: 'Shut', closed_date: '2026-12-02', reason: 'author-request', reason_text: 'Author Request' } },
    back: { state: 'open', row: { slug: 'back' } },
    gone: { state: 'gone' },
  };
  const lookup = async (slug) => {
    if (slug === 'boom') {
      throw new Error('network');
    }
    return answers[slug];
  };
  const out = await confirmClosures(['shut', 'back', 'gone', 'boom'], lookup);
  assert.equal(out.closed[0].reason, 'author-request');
  assert.deepEqual(out.recovered, [{ slug: 'back' }]);
  assert.deepEqual(out.gone, ['gone']);
  assert.deepEqual(out.errors, ['boom']);
});
