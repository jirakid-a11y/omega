// Folder tree sidebar (directory navigation only), Finder-style: expandable
// nodes with a video count on the right, lazily loading children on expand.
// Reuses VirtualList so a tree with thousands of visible rows stays smooth.

import { VirtualList } from './virtualList.js';

const ROW_H = 30; // compact tree rows (must match .tree-row height in CSS)

export class FolderTree {
  /**
   * @param {Object} deps
   * @param {{ name: string, list: Function }} deps.source
   * @param {Map<string, number>} deps.counts  Live counts from the scanner.
   * @param {(path: string) => void} deps.onSelect
   * @param {{ viewport: HTMLElement, sizer: HTMLElement }} deps.els
   */
  constructor({ source, counts, onSelect, els }) {
    this.source = source;
    this.counts = counts;
    this.onSelect = onSelect;
    this.rootName = source.name;

    this.expanded = new Set();
    this.children = new Map(); // path -> folders[]
    this.leaves = new Set(); // paths known to have no subfolders
    this.selected = '';

    this.list = new VirtualList({
      viewport: els.viewport,
      sizer: els.sizer,
      rowHeight: ROW_H,
      renderRow: (row) => this._renderRow(row),
    });
  }

  async init() {
    this.children.set('', (await this.source.list('')).folders);
    this.expanded.add('');
    this.selected = '';
    this._rebuild();
  }

  /** Re-render (used by the scanner to refresh counts live). */
  refreshCounts() {
    this._rebuild();
  }

  /** Collapse everything back to the root. */
  collapseAll() {
    this.expanded.clear();
    this.expanded.add('');
    this._rebuild();
  }

  /** Toggle a node's expansion, lazily loading its children. @param {string} path */
  async toggle(path) {
    if (this.expanded.has(path)) {
      this.expanded.delete(path);
      this._rebuild();
      return;
    }
    await this._ensureChildren(path);
    this.expanded.add(path);
    this._rebuild();
  }

  /** Reveal (expand ancestors of) and select a path — used by breadcrumb clicks. */
  async selectPath(path) {
    const parts = path ? path.split('/') : [];
    let acc = '';
    await this._ensureChildren('');
    this.expanded.add('');
    for (const part of parts) {
      await this._ensureChildren(acc);
      this.expanded.add(acc);
      acc = acc ? `${acc}/${part}` : part;
    }
    this._select(path);
  }

  async _ensureChildren(path) {
    if (this.children.has(path)) return;
    let folders = [];
    try {
      folders = (await this.source.list(path)).folders;
    } catch (_) {
      folders = [];
    }
    this.children.set(path, folders);
    if (!folders.length) this.leaves.add(path);
  }

  _select(path) {
    this.selected = path;
    this._rebuild();
    this.onSelect(path);
  }

  _flatten() {
    const rows = [{ path: '', name: this.rootName, depth: 0 }];
    const walk = (path, depth) => {
      if (!this.expanded.has(path)) return;
      for (const f of this.children.get(path) || []) {
        rows.push({ path: f.path, name: f.name, depth });
        walk(f.path, depth + 1);
      }
    };
    walk('', 1);
    return rows;
  }

  _rebuild() {
    this.list.setRows(this._flatten());
  }

  /** @param {{path: string, name: string, depth: number}} row */
  _renderRow(row) {
    const el = document.createElement('div');
    el.className = 'tree-row' + (row.path === this.selected ? ' selected' : '');
    el.style.paddingLeft = `${8 + row.depth * 14}px`;

    const canExpand = !this.leaves.has(row.path);
    const twist = canExpand ? (this.expanded.has(row.path) ? '▾' : '▸') : '';
    el.innerHTML =
      '<span class="tw"></span><span class="tw-ico">📁</span>' +
      '<span class="tw-name"></span><span class="tw-count"></span>';
    const tw = el.querySelector('.tw');
    tw.textContent = twist;
    tw.onclick = (e) => {
      e.stopPropagation();
      this.toggle(row.path);
    };
    el.querySelector('.tw-name').textContent = row.path === '' ? this.rootName : row.name;
    const c = this.counts.get(row.path);
    if (c != null) el.querySelector('.tw-count').textContent = c.toLocaleString();

    el.onclick = () => this._select(row.path);
    return el;
  }
}
