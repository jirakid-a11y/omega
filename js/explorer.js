// Media view: renders the current folder's videos as a virtualized thumbnail
// grid, with sorting, lazy thumbnails, play/duration overlays, and a "corrupt
// file" tile when a video can't be decoded. Directory navigation lives in the
// sidebar tree; this owns only the content area.

import { VirtualGrid } from './virtualGrid.js';
import { pLimit } from './pLimit.js';
import { createThumbnail, formatDuration } from './thumbnailer.js';

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

const COMPARATORS = {
  'name-asc': (a, b) => collator.compare(a.name, b.name),
  'name-desc': (a, b) => collator.compare(b.name, a.name),
  newest: (a, b) => (b._mtime || 0) - (a._mtime || 0),
  oldest: (a, b) => (a._mtime || 0) - (b._mtime || 0),
};

export class Explorer {
  /**
   * @param {Object} deps
   * @param {(file: File, name: string) => void} deps.onPlay
   * @param {(path: string) => void} deps.onOpenFolder  Navigate into a folder tile.
   * @param {Object} deps.els
   * @param {HTMLElement} deps.els.gridViewport
   * @param {HTMLElement} deps.els.gridSizer
   */
  constructor({ onPlay, onOpenFolder, els }) {
    this.onPlay = onPlay;
    this.onOpenFolder = onOpenFolder;
    this.els = els;

    /** @type {{ name: string, list: Function, getFile: Function }|null} */
    this.source = null;
    this.path = '';
    this.folders = [];
    this.files = [];
    this._sorted = [];
    this._counts = null; // optional live folder counts (from the scanner)
    this.sort = 'newest';
    this.activePath = null;

    this._thumbLimit = pLimit(Math.min(6, Math.max(3, (navigator.hardwareConcurrency || 4) - 1)));
    this._dateLimit = pLimit(16);
    this._dateToken = null;

    // Thumbnail cache keyed by file path (survives folder navigation, so
    // revisiting a folder is instant). LRU-evicted to bound memory.
    /** @type {Map<string, { url: string, duration: number }>} */
    this._thumbCache = new Map();
    this._cacheMax = 600;
    this._failed = new Set(); // paths that couldn't be decoded — don't retry
    this._repaintScheduled = false;

    this.grid = new VirtualGrid({
      viewport: els.gridViewport,
      sizer: els.gridSizer,
      minCellWidth: 180,
      cellHeight: 300,
      gap: 12,
      overscanRows: 3, // prefetch a little above/below the viewport
      renderCell: (item) => this._renderCell(item),
    });
  }

  setSource(source) {
    this.source = source;
    this.activePath = null;
    this._clearCache(); // a different library — drop old thumbnails
  }

  /** Re-wrap the content after the viewport width changes (e.g. sidebar toggle). */
  relayout() {
    this.grid.relayout();
  }

  /** Provide the live folder-count map (from the scanner) for folder tiles. */
  setCounts(counts) {
    this._counts = counts;
  }

  /** Repaint so folder tiles pick up freshly-scanned counts. */
  refreshCounts() {
    this.grid.paint();
  }

  /** @param {string} sort */
  setSort(sort) {
    this.sort = sort;
    this._render();
    this._maybeLoadDates();
  }

  /** Load and display a folder's videos. @param {string} path */
  async show(path) {
    if (!this.source) return;
    this.path = path;
    try {
      const listing = await this.source.list(path);
      this.folders = listing.folders;
      this.files = listing.files;
      this._render();
      this._maybeLoadDates();
    } catch (err) {
      this.folders = [];
      this.files = [];
      this._render();
      this.els.gridSizer.innerHTML = `<div class="grid-empty">⚠️ ${err.message}</div>`;
    }
  }

  // --- rendering -----------------------------------------------------------

  _render() {
    const files = [...this.files].sort(COMPARATORS[this.sort] || COMPARATORS['name-asc']);
    this._sorted = files; // playlist for Prev/Next = videos only (folders excluded)
    // Folders first (as provided, name-sorted), then videos — like a file browser.
    const items = [
      ...this.folders.map((f) => ({ type: 'folder', item: f })),
      ...files.map((f) => ({ type: 'file', item: f })),
    ];
    this.grid.setItems(items, true);
  }

  /** For date sorts, fetch lastModified for all files, then re-render once. */
  async _maybeLoadDates() {
    if (this.sort !== 'newest' && this.sort !== 'oldest') return;
    const pending = this.files.filter((f) => f._mtime == null);
    if (!pending.length) return;
    const token = (this._dateToken = {});
    await Promise.all(
      pending.map((f) =>
        this._dateLimit(async () => {
          try {
            f._mtime = (await this.source.getFile(f)).lastModified || 0;
          } catch (_) {
            f._mtime = 0;
          }
        })
      )
    );
    if (this._dateToken === token) this._render(); // still the same folder
  }

  /** Dispatch a grid cell by kind. @param {{type: string, item: any}} entry */
  _renderCell(entry) {
    return entry.type === 'folder'
      ? this._renderFolderTile(entry.item)
      : this._renderVideoTile(entry.item);
  }

  /** Folder tile — click to drill into it. @param {{name: string, path: string}} folder */
  _renderFolderTile(folder) {
    const cell = document.createElement('div');
    cell.className = 'cell folder-cell';
    cell.innerHTML =
      '<div class="thumb folder-thumb"><span class="folder-glyph">📁</span><span class="folder-count"></span></div>' +
      '<div class="cell-name"></div>';
    cell.querySelector('.cell-name').textContent = folder.name;
    const count = this._counts ? this._counts.get(folder.path) : null;
    if (count != null) cell.querySelector('.folder-count').textContent = count.toLocaleString();
    cell.onclick = () => this.onOpenFolder && this.onOpenFolder(folder.path);
    return cell;
  }

  /** Video tile. @param {any} file */
  _renderVideoTile(file) {
    const cell = document.createElement('div');
    cell.className = 'cell' + (file.path === this.activePath ? ' active' : '');
    cell.innerHTML =
      '<div class="thumb">' +
      '<img alt="" />' +
      '<span class="thumb-ph">🎞️</span>' +
      '<span class="corrupt"><span class="corrupt-ico">🗎</span>Video can\'t be played because the file is corrupt.</span>' +
      '<span class="play">▶</span>' +
      '<span class="dur"></span>' +
      '</div>' +
      '<div class="cell-name"></div>';
    const img = cell.querySelector('img');
    const dur = cell.querySelector('.dur');
    cell.querySelector('.cell-name').textContent = file.name;

    const cached = this._thumbCache.get(file.path);
    if (cached) {
      file.thumbUrl = cached.url;
      file.duration = cached.duration;
    }

    if (file.thumbUrl) {
      img.src = file.thumbUrl;
      img.classList.add('loaded');
      if (file.duration) dur.textContent = formatDuration(file.duration);
    } else if (this._failed.has(file.path)) {
      cell.querySelector('.thumb').classList.add('failed');
    } else {
      this._queueThumb(file, cell);
    }

    cell.onclick = () => this._play(file);
    return cell;
  }

  /** Generate a thumbnail lazily (only for visible tiles). */
  _queueThumb(file, cell) {
    if (file._thumbing || this._thumbCache.has(file.path) || this._failed.has(file.path)) return;
    file._thumbing = true;
    this._thumbLimit(async () => {
      file._thumbing = false;
      // If the tile scrolled off before a slot opened, skip it so the slot goes
      // to a currently-visible tile; a repaint re-queues it if still needed.
      if (!cell.isConnected) {
        this._scheduleRepaint();
        return;
      }
      const blob = await this.source.getFile(file);
      const { url, duration } = await createThumbnail(blob);
      this._cacheSet(file.path, url, duration);
      this._scheduleRepaint();
    }).catch(() => {
      file._thumbing = false;
      this._failed.add(file.path);
      this._scheduleRepaint();
    });
  }

  /** Coalesce many thumbnail completions into one repaint per frame. */
  _scheduleRepaint() {
    if (this._repaintScheduled) return;
    this._repaintScheduled = true;
    requestAnimationFrame(() => {
      this._repaintScheduled = false;
      this.grid.paint();
    });
  }

  _cacheSet(path, url, duration) {
    const prev = this._thumbCache.get(path);
    if (prev && prev.url !== url) revoke(prev.url);
    this._thumbCache.set(path, { url, duration });
    while (this._thumbCache.size > this._cacheMax) {
      const oldest = this._thumbCache.keys().next().value;
      revoke(this._thumbCache.get(oldest).url);
      this._thumbCache.delete(oldest);
    }
  }

  _clearCache() {
    for (const { url } of this._thumbCache.values()) revoke(url);
    this._thumbCache.clear();
    this._failed.clear();
  }

  /** Play a specific file (from a click). @param {any} file */
  async _play(file) {
    const i = this._sorted.findIndex((f) => f.path === file.path);
    await this._playAt(i >= 0 ? i : 0);
  }

  /** Play the video at a given index in the current sorted list. @param {number} index */
  async _playAt(index) {
    const file = this._sorted[index];
    if (!file) return;
    this.activePath = file.path;
    this.grid.paint();
    try {
      const blob = await this.source.getFile(file);
      this.onPlay(blob, file.name, {
        hasPrev: index > 0,
        hasNext: index < this._sorted.length - 1,
      });
    } catch (_) {
      /* ignore — corrupt/unreadable */
    }
  }

  /** Advance to the next video in the lightbox. */
  playNext() {
    this._step(1);
  }

  /** Go to the previous video in the lightbox. */
  playPrev() {
    this._step(-1);
  }

  /** @param {number} delta */
  _step(delta) {
    if (!this._sorted.length) return;
    // Recompute from the active path so re-sorting mid-playback still works.
    let i = this._sorted.findIndex((f) => f.path === this.activePath);
    if (i < 0) i = delta > 0 ? -1 : this._sorted.length;
    const next = i + delta;
    if (next >= 0 && next < this._sorted.length) this._playAt(next);
  }

}

/** @param {string} url */
function revoke(url) {
  try {
    URL.revokeObjectURL(url);
  } catch (_) {
    /* noop */
  }
}
