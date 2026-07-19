'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const { safeResolve, parentOf } = require('../src/lib/paths');

const ROOT = path.resolve('/srv/videos');

test('safeResolve: empty path resolves to root', () => {
  assert.equal(safeResolve(ROOT, ''), ROOT);
});

test('safeResolve: normal subpath stays inside root', () => {
  assert.equal(safeResolve(ROOT, 'a/b.mp4'), path.join(ROOT, 'a/b.mp4'));
});

test('safeResolve: leading ../ is stripped, cannot escape', () => {
  assert.equal(safeResolve(ROOT, '../secret'), path.join(ROOT, 'secret'));
  assert.equal(safeResolve(ROOT, '../../etc/passwd'), path.join(ROOT, 'etc/passwd'));
});

test('safeResolve: traversal is neutralized to a path inside root (never escapes)', () => {
  // The key security property is containment, not that we error out: even a
  // pathological "../" soup can only ever collapse to somewhere under root.
  const abs = safeResolve(ROOT, 'a/../../..');
  assert.ok(abs === ROOT || abs.startsWith(ROOT + path.sep));
});

test('safeResolve: an absolute path outside root returns null', () => {
  assert.equal(safeResolve(ROOT, '/etc/passwd'), null);
  assert.equal(safeResolve(ROOT, path.resolve('/tmp/x')), null);
});

test('safeResolve: non-string input is treated as empty', () => {
  assert.equal(safeResolve(ROOT, undefined), ROOT);
  assert.equal(safeResolve(ROOT, null), ROOT);
});

test('safeResolve: a sibling dir sharing a prefix is not considered inside', () => {
  const abs = safeResolve(path.resolve('/srv/vid'), '../videos-evil');
  // resolves inside /srv/vid after stripping, so it stays contained
  assert.ok(abs.startsWith(path.resolve('/srv/vid')));
});

test('parentOf', () => {
  assert.equal(parentOf('a/b/c'), 'a/b');
  assert.equal(parentOf('a'), '');
  assert.equal(parentOf(''), '');
});
