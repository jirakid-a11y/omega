'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

// VirtualGrid is browser ES-module code. We load its source, strip the export,
// and eval it against minimal DOM stubs so the scaling guarantee — "DOM cell
// count stays bounded no matter how many items, and column count adapts to
// width" — is a tested invariant. This is what lets the thumbnail grid handle
// thousands of videos (and only render/thumbnail the visible ones).

function loadVirtualGrid(stubs) {
  const src = fs
    .readFileSync(path.join(__dirname, '..', 'public', 'js', 'virtualGrid.js'), 'utf8')
    .replace(/export\s+class/, 'class');
  return new Function('window', 'document', `${src}; return VirtualGrid;`)(
    stubs.window,
    stubs.document
  );
}

function makeHarness({ clientWidth = 1000, clientHeight = 800 } = {}) {
  let appended = 0;
  const stubs = {
    window: { addEventListener() {} },
    document: { createDocumentFragment: () => ({ appendChild: () => appended++ }) },
  };
  const VirtualGrid = loadVirtualGrid(stubs);
  const viewport = { addEventListener() {}, scrollTop: 0, clientWidth, clientHeight };
  const sizer = { style: {}, replaceChildren() {} };
  const grid = new VirtualGrid({
    viewport,
    sizer,
    minCellWidth: 210,
    cellHeight: 170,
    gap: 12,
    padding: 12,
    renderCell: () => ({ style: {} }),
  });
  return { grid, viewport, sizer, count: () => appended, reset: () => (appended = 0) };
}

test('column count adapts to viewport width', () => {
  const wide = makeHarness({ clientWidth: 1000 });
  wide.grid.setItems(Array.from({ length: 100 }, (_, i) => i));
  assert.equal(wide.grid.cols, 4); // (1000-24+12) / (210+12) = 4

  const narrow = makeHarness({ clientWidth: 500 });
  narrow.grid.setItems(Array.from({ length: 100 }, (_, i) => i));
  assert.equal(narrow.grid.cols, 2);
});

test('renders a bounded number of cells for a huge grid', () => {
  const h = makeHarness({ clientWidth: 1000, clientHeight: 800 });
  const items = Array.from({ length: 20000 }, (_, i) => i);

  // Visible rows ≈ ceil(800/182)=5, + overscan 2 top & bottom => ≤ 9 rows * 4 cols.
  const rowH = 170 + 12;
  const upperBound = (Math.ceil(800 / rowH) + 2 * 2 + 1) * 4;

  h.reset();
  h.grid.setItems(items, true);
  assert.ok(h.count() <= upperBound, `top: rendered ${h.count()} cells`);

  h.viewport.scrollTop = 10000 * rowH; // middle
  h.reset();
  h.grid.paint();
  assert.ok(h.count() <= upperBound, `middle: rendered ${h.count()} cells`);
});

test('sizer height reflects the full grid so the scrollbar is correct', () => {
  const h = makeHarness({ clientWidth: 1000 });
  h.grid.setItems(Array.from({ length: 100 }, (_, i) => i)); // 100 items / 4 cols = 25 rows
  const expected = 12 * 2 + 25 * (170 + 12);
  assert.equal(h.sizer.style.height, `${expected}px`);
});
