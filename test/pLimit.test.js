'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { pLimit } = require('../src/lib/pLimit');

test('never exceeds the concurrency cap', async () => {
  const limit = pLimit(3);
  let active = 0;
  let maxActive = 0;

  const task = () =>
    limit(async () => {
      active++;
      maxActive = Math.max(maxActive, active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
    });

  await Promise.all(Array.from({ length: 20 }, task));
  assert.ok(maxActive <= 3, `maxActive was ${maxActive}`);
});

test('returns results and propagates rejections', async () => {
  const limit = pLimit(2);
  assert.equal(await limit(async () => 42), 42);
  await assert.rejects(() => limit(async () => { throw new Error('boom'); }), /boom/);
});
