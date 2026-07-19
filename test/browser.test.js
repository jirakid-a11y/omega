'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { DirectoryBrowser } = require('../src/services/browser');

function makeTree() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vv-browse-'));
  fs.mkdirSync(path.join(root, 'Movies'));
  fs.mkdirSync(path.join(root, 'Shows'));
  fs.mkdirSync(path.join(root, '.git')); // hidden -> skipped
  fs.writeFileSync(path.join(root, 'readme.txt'), 'not a dir');
  return root;
}

test('listDirs returns only subdirectories (no files, no hidden), sorted', async () => {
  const root = makeTree();
  const b = new DirectoryBrowser();
  const res = await b.listDirs(root);
  assert.equal(res.path, root);
  assert.deepEqual(
    res.dirs.map((d) => d.name),
    ['Movies', 'Shows']
  );
  assert.ok(res.parent && res.parent === path.dirname(root));
});

test('listDirs on a file path fails', async () => {
  const root = makeTree();
  const b = new DirectoryBrowser();
  await assert.rejects(
    () => b.listDirs(path.join(root, 'readme.txt')),
    (e) => e.code === 'NOT_FOUND'
  );
});

test('browseBase fences navigation and hides the parent at the base', async () => {
  const root = makeTree();
  const b = new DirectoryBrowser({ browseBase: root });

  const atBase = await b.listDirs(root);
  assert.equal(atBase.parent, null); // cannot go above the base

  await assert.rejects(
    () => b.listDirs(path.dirname(root)),
    (e) => e.code === 'INVALID_PATH'
  );
});
