'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { Library } = require('../src/services/library');

/** Build a throwaway directory tree and return its root. */
function makeFixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vv-test-'));
  fs.mkdirSync(path.join(root, 'Season 2'));
  fs.mkdirSync(path.join(root, 'Season 10'));
  fs.writeFileSync(path.join(root, 'a.mp4'), 'x'.repeat(10));
  fs.writeFileSync(path.join(root, 'b.mkv'), 'x'.repeat(20));
  fs.writeFileSync(path.join(root, 'notes.txt'), 'ignore me');
  fs.writeFileSync(path.join(root, '.hidden.mp4'), 'skip me');
  return root;
}

test('listFolder returns folders + videos, skips non-video and hidden', async () => {
  const root = makeFixture();
  const lib = new Library({ listCacheTtlMs: 0 });
  const listing = await lib.listFolder(root, '');

  assert.equal(listing.root, root);
  assert.deepEqual(
    listing.folders.map((f) => f.name),
    ['Season 2', 'Season 10'] // natural (numeric) sort, not lexicographic
  );
  assert.deepEqual(
    listing.files.map((f) => f.name),
    ['a.mp4', 'b.mkv']
  );
  assert.equal(listing.files.find((f) => f.name === 'b.mkv').size, 20);
});

test('listFolder rejects path traversal (cannot escape the chosen root)', async () => {
  const root = makeFixture();
  const lib = new Library({});
  // "../.." collapses back inside root, so it lists root — never a parent dir.
  const listing = await lib.listFolder(root, '../../..');
  assert.equal(listing.root, root);
});

test('listFolder with no root throws INVALID_ROOT', async () => {
  const lib = new Library({});
  await assert.rejects(() => lib.listFolder('', ''), (e) => e.code === 'INVALID_ROOT');
  await assert.rejects(() => lib.listFolder(undefined, ''), (e) => e.code === 'INVALID_ROOT');
});

test('listFolder with a non-existent root throws INVALID_ROOT', async () => {
  const lib = new Library({});
  await assert.rejects(
    () => lib.listFolder('/definitely/not/here/xyz', ''),
    (e) => e.code === 'INVALID_ROOT'
  );
});

test('listFolder on a missing subfolder throws NOT_FOUND', async () => {
  const root = makeFixture();
  const lib = new Library({});
  await assert.rejects(() => lib.listFolder(root, 'nope'), (e) => e.code === 'NOT_FOUND');
});

test('browseBase fences which roots are allowed', async () => {
  const root = makeFixture();
  const lib = new Library({ browseBase: path.join(root, 'Season 2') });
  await assert.rejects(() => lib.listFolder(root, ''), (e) => e.code === 'INVALID_ROOT');
  // A root inside the base is fine.
  const ok = await lib.listFolder(path.join(root, 'Season 2'), '');
  assert.equal(ok.folders.length + ok.files.length, 0);
});

test('cache returns identical listing until folder mtime changes', async () => {
  const root = makeFixture();
  const lib = new Library({ listCacheTtlMs: 60000 });
  const first = await lib.listFolder(root, '');
  const second = await lib.listFolder(root, '');
  assert.equal(first, second); // same cached object reference

  fs.writeFileSync(path.join(root, 'c.mp4'), 'x'); // changes folder mtime
  const third = await lib.listFolder(root, '');
  assert.notEqual(first, third);
  assert.ok(third.files.some((f) => f.name === 'c.mp4'));
});

test('statFile returns size for a real file and rejects a directory', async () => {
  const root = makeFixture();
  const lib = new Library({});
  const { stat } = await lib.statFile(root, 'a.mp4');
  assert.equal(stat.size, 10);
  await assert.rejects(() => lib.statFile(root, 'Season 2'), (e) => e.code === 'NOT_FOUND');
});
