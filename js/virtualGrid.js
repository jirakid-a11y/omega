// Reusable fixed-cell-height grid virtualizer: only the cells visible in the
// viewport are in the DOM, so a folder with thousands of thumbnails stays
// smooth (and only visible cells ever request a thumbnail). Column count adapts
// to the viewport width.

export class VirtualGrid {
  /**
   * @param {Object} opts
   * @param {HTMLElement} opts.viewport   Scrolling container.
   * @param {HTMLElement} opts.sizer      Inner spacer (position: relative).
   * @param {number} opts.minCellWidth    Minimum cell width in px (drives column count).
   * @param {number} opts.cellHeight      Fixed cell height in px.
   * @param {number} [opts.gap=12]        Gap between cells.
   * @param {number} [opts.padding=12]    Padding around the grid.
   * @param {number} [opts.overscanRows=2]
   * @param {(item: any, index: number) => HTMLElement} opts.renderCell
   */
  constructor({ viewport, sizer, minCellWidth, cellHeight, gap = 12, padding = 12, overscanRows = 2, renderCell }) {
    this.viewport = viewport;
    this.sizer = sizer;
    this.minCellWidth = minCellWidth;
    this.cellHeight = cellHeight;
    this.gap = gap;
    this.padding = padding;
    this.overscanRows = overscanRows;
    this.renderCell = renderCell;
    /** @type {any[]} */
    this.items = [];
    this.cols = 1;
    this.cellWidth = minCellWidth;
    this._ticking = false;

    this.viewport.addEventListener('scroll', () => this._onScroll());
    window.addEventListener('resize', () => this.relayout());
  }

  /** Recompute columns for the current viewport width and repaint. Call after
   *  any layout change that resizes the viewport without a window resize (e.g.
   *  collapsing the sidebar). */
  relayout() {
    this._measure();
    this.paint();
  }

  /** @param {any[]} items @param {boolean} [resetScroll=false] */
  setItems(items, resetScroll = false) {
    this.items = items;
    if (resetScroll) this.viewport.scrollTop = 0;
    this._measure();
    this.paint();
  }

  /** Recompute columns / cell width / total height from the viewport width. */
  _measure() {
    const inner = Math.max(0, this.viewport.clientWidth - this.padding * 2);
    this.cols = Math.max(1, Math.floor((inner + this.gap) / (this.minCellWidth + this.gap)));
    this.cellWidth = Math.floor((inner - this.gap * (this.cols - 1)) / this.cols);
    const rows = Math.ceil(this.items.length / this.cols);
    this.sizer.style.height = `${this.padding * 2 + rows * (this.cellHeight + this.gap)}px`;
  }

  /** Paint only the rows of cells currently within the viewport. */
  paint() {
    const rowH = this.cellHeight + this.gap;
    const { scrollTop, clientHeight } = this.viewport;
    const rows = Math.ceil(this.items.length / this.cols);
    const startRow = Math.max(0, Math.floor((scrollTop - this.padding) / rowH) - this.overscanRows);
    const endRow = Math.min(rows, Math.ceil((scrollTop + clientHeight - this.padding) / rowH) + this.overscanRows);

    const frag = document.createDocumentFragment();
    for (let r = startRow; r < endRow; r++) {
      for (let c = 0; c < this.cols; c++) {
        const i = r * this.cols + c;
        if (i >= this.items.length) break;
        const cell = this.renderCell(this.items[i], i);
        cell.style.position = 'absolute';
        cell.style.width = `${this.cellWidth}px`;
        cell.style.height = `${this.cellHeight}px`;
        cell.style.top = `${this.padding + r * rowH}px`;
        cell.style.left = `${this.padding + c * (this.cellWidth + this.gap)}px`;
        frag.appendChild(cell);
      }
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
