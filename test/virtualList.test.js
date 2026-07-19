'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

// VirtualList is browser ES-module code (public/js). We load its source, strip
// the `export` keyword, and eval it against minimal DOM stubs so the scaling
// guarantee — "DOM node count stays bounded no matter how many rows" — is a
// tested invariant, not just a hope. This is the property that lets the file
// list handle 5,000+ (and far more) entries smoothly.

function loadVirtualList(stubs) {
  const src = fs
    .readFileSync(path.join(__dirname, '..', 'public', 'js', 'virtualList.js'), 'utf8')
    .replace(/export\s+class/, 'class');
  const sandbox = new Function('window', 'document', `${src}; return VirtualList;`);
  return sandbox(stubs.window, stubs.document);
}

function makeHarness(clientHeight = 600) {
  let appended = 0;
  const stubs = {
    window: { addEventListener() {} },
    document: { createDocumentFragment: () => ({ appendChild: () => appended++ }) },
  };
  const VirtualList = loadVirtualList(stubs);
  const viewport = { addEventListener() {}, scrollTop: 0, clientHeight };
  const sizer = { style: {}, innerHTML: '', replaceChildren() {} };
  const list = new VirtualList({
    viewport,
    sizer,
    rowHeight: 40,
    renderRow: () => ({ style: {} }),
    overscan: 6,
  });
  return { list, viewport, sizer, count: () => appended, reset: () => (appended = 0) };
}

test('renders a bounded number of DOM nodes for a huge list', () => {
  const h = makeHarness(600);
  const rows = Array.from({ length: 10000 }, (_, i) => ({ type: 'file', i }));

  // A 600px viewport with 40px rows shows ~15 rows; + overscan(6) top & bottom.
  const upperBound = Math.ceil(600 / 40) + 6 * 2 + 2; // small slack

  h.reset();
  h.list.setRows(rows, true);
  assert.ok(h.count() <= upperBound, `top: rendered ${h.count()} nodes`);

  h.viewport.scrollTop = 5000 * 40; // middle
  h.reset();
  h.list.paint();
  assert.ok(h.count() <= upperBound, `middle: rendered ${h.count()} nodes`);

  h.viewport.scrollTop = rows.length * 40 - 600; // bottom
  h.reset();
  h.list.paint();
  assert.ok(h.count() <= upperBound, `bottom: rendered ${h.count()} nodes`);
});

test('sizer height reflects the full list so the scrollbar is correct', () => {
  const h = makeHarness(600);
  h.list.setRows(Array.from({ length: 6200 }, () => ({ type: 'file' })), true);
  assert.equal(h.sizer.style.height, `${6200 * 40}px`);
});
