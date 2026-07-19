'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { parseRange } = require('../src/routes/api');

const SIZE = 1000;

test('no header -> null (send whole file)', () => {
  assert.equal(parseRange(undefined, SIZE), null);
});

test('non-bytes header -> null', () => {
  assert.equal(parseRange('items=0-10', SIZE), null);
});

test('open-ended range fills to last byte', () => {
  assert.deepEqual(parseRange('bytes=200-', SIZE), { start: 200, end: 999 });
});

test('closed range parsed verbatim', () => {
  assert.deepEqual(parseRange('bytes=0-499', SIZE), { start: 0, end: 499 });
});

test('suffix-less start defaults to 0', () => {
  assert.deepEqual(parseRange('bytes=-', SIZE), { start: 0, end: 999 });
});

test('start beyond size is unsatisfiable', () => {
  assert.equal(parseRange('bytes=1000-1200', SIZE), 'unsatisfiable');
});

test('end beyond size is unsatisfiable', () => {
  assert.equal(parseRange('bytes=0-1000', SIZE), 'unsatisfiable');
});

test('inverted range is unsatisfiable', () => {
  assert.equal(parseRange('bytes=500-100', SIZE), 'unsatisfiable');
});
