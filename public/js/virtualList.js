// Reusable fixed-height list virtualizer: only rows visible in the viewport are
// ever in the DOM, so a folder with tens of thousands of entries stays smooth.
// Kept generic (no knowledge of folders/videos) so other lists can reuse it.

export class VirtualList {
  /**
   * @param {Object} opts
   * @param {HTMLElement} opts.viewport   Scrolling container.
   * @param {HTMLElement} opts.sizer      Inner spacer element (position: relative).
   * @param {number} opts.rowHeight       Fixed row height in px (must match CSS).
   * @param {(row: any, index: number) => HTMLElement} opts.renderRow
   * @param {number} [opts.overscan=6]     Extra rows rendered above/below.
   */
  constructor({ viewport, sizer, rowHeight, renderRow, overscan = 6 }) {
    this.viewport = viewport;
    this.sizer = sizer;
    this.rowHeight = rowHeight;
    this.renderRow = renderRow;
    this.overscan = overscan;
    /** @type {any[]} */
    this.rows = [];
    this._ticking = false;

    this.viewport.addEventListener('scroll', () => this._onScroll());
    window.addEventListener('resize', () => this.paint());
  }

  /**
   * Replace the row model and repaint. Pass `resetScroll` when the list content
   * changes meaning (new folder / new search) so we start at the top.
   * @param {any[]} rows
   * @param {boolean} [resetScroll=false]
   */
  setRows(rows, resetScroll = false) {
    this.rows = rows;
    if (resetScroll) this.viewport.scrollTop = 0;
    this.sizer.style.height = `${rows.length * this.rowHeight}px`;
    this.paint();
  }

  /** Repaint just the rows currently within the viewport window. */
  paint() {
    const { scrollTop, clientHeight } = this.viewport;
    const start = Math.max(0, Math.floor(scrollTop / this.rowHeight) - this.overscan);
    const end = Math.min(
      this.rows.length,
      Math.ceil((scrollTop + clientHeight) / this.rowHeight) + this.overscan
    );

    const frag = document.createDocumentFragment();
    for (let i = start; i < end; i++) {
      const el = this.renderRow(this.rows[i], i);
      el.style.top = `${i * this.rowHeight}px`;
      frag.appendChild(el);
    }
    this.sizer.replaceChildren(frag);
  }

  _onScroll() {
    if (this._ticking) return;
    this._ticking = true;
    requestAnimationFrame(() => {
      this.paint();
      this._ticking = false;
    });
  }
}
