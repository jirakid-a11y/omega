'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

// TreeSource is browser ES-module code that turns a flat webkitdirectory
// FileList into a navigable folder tree. We load it (stripping the ES import and
// inlining videoTypes) so the tree-building logic is a tested invariant.
function loadTreeSource() {
  const dir = path.join(__dirname, '..', 'public', 'js');
  const videoTypes = fs
    .readFileSync(path.join(dir, 'videoTypes.js'), 'utf8')
    .replace(/export (const|function)/g, '$1');
  const treeSrc = fs
    .readFileSync(path.join(dir, 'sources', 'treeSource.js'), 'utf8')
    .replace(/import \{[^}]*\} from '\.\.\/videoTypes\.js';/, '')
    .replace(/export class/, 'class');
  return new Function(`${videoTypes}\n${treeSrc}\nreturn TreeSource;`)();
}

const TreeSource = loadTreeSource();

// Duck-typed File objects: the code only reads name/webkitRelativePath/size.
const FILES = [
  { name: 'a.mp4', webkitRelativePath: 'MyLib/a.mp4', size: 10 },
  { name: 'notes.txt', webkitRelativePath: 'MyLib/notes.txt', size: 5 }, // not video
  { name: 'b.mkv', webkitRelativePath: 'MyLib/Season 1/b.mkv', size: 20 },
  { name: 'c.webm', webkitRelativePath: 'MyLib/Season 1/c.webm', size: 30 },
  { name: 'd.mov', webkitRelativePath: 'MyLib/Season 10/d.mov', size: 40 },
];

test('fromFileList: root name comes from the first path segment', () => {
  const src = TreeSource.fromFileList(FILES);
  assert.equal(src.name, 'MyLib');
});

test('fromFileList: root listing has subfolders + videos, skips non-video', async () => {
  const src = TreeSource.fromFileList(FILES);
  const listing = await src.list('');
  assert.deepEqual(
    listing.folders.map((f) => f.name),
    ['Season 1', 'Season 10'] // numeric-aware sort
  );
  assert.deepEqual(
    listing.files.map((f) => f.name),
    ['a.mp4']
  );
  assert.equal(listing.files[0].size, 10);
});

test('fromFileList: nested folder listing resolves correctly', async () => {
  const src = TreeSource.fromFileList(FILES);
  const listing = await src.list('Season 1');
  assert.deepEqual(
    listing.files.map((f) => `${f.name}:${f.size}`),
    ['b.mkv:20', 'c.webm:30']
  );
  assert.equal(listing.path, 'Season 1');
});

test('getFile returns the underlying File for playback', async () => {
  const src = TreeSource.fromFileList(FILES);
  const listing = await src.list('');
  const file = await src.getFile(listing.files[0]);
  assert.equal(file, FILES[0]);
});

test('empty FileList yields a usable, empty source', async () => {
  const src = TreeSource.fromFileList([]);
  const listing = await src.list('');
  assert.equal(listing.folders.length, 0);
  assert.equal(listing.files.length, 0);
});

test('excludes macOS ._ sidecars and files inside hidden folders', async () => {
  const src = TreeSource.fromFileList([
    { name: 'real.mp4', webkitRelativePath: 'MyLib/real.mp4', size: 1 },
    { name: '._real.mp4', webkitRelativePath: 'MyLib/._real.mp4', size: 1 }, // AppleDouble
    { name: '._nested.mp4', webkitRelativePath: 'MyLib/Season 1/._nested.mp4', size: 1 },
    { name: 'clip.mp4', webkitRelativePath: 'MyLib/.cache/clip.mp4', size: 1 }, // hidden folder
  ]);
  const root = await src.list('');
  assert.deepEqual(root.files.map((f) => f.name), ['real.mp4']);
  // The hidden ".cache" folder must not appear as a subfolder either.
  assert.deepEqual(root.folders.map((f) => f.name), []);
});
