// Entry point: opening screen → viewer (folder tree + media grid), top-bar
// controls (sort, grid/list, sidebar toggle), a background counts scan, the
// breadcrumb, the status bar, and a modal player.

import { Player } from './player.js';
import { Explorer } from './explorer.js';
import { FolderTree } from './tree.js';
import { createOpener } from './open.js';
import { createScanner } from './scanner.js';

const $ = (id) => document.getElementById(id);

const emptyEl = $('empty');
const viewerEl = $('viewer');
const sidebarEl = $('sidebar');
const modalEl = $('modal');
const statusEl = $('status');
const breadcrumbEl = $('breadcrumb');

const player = new Player($('video'), $('now-playing'));

let tree = null;
let scanner = null;
/** @type {{name:string}|null} */
let source = null;

const explorer = new Explorer({
  onPlay: (blob, name, nav) => openPlayer(blob, name, nav),
  // Clicking a folder tile navigates via the tree (keeps sidebar + breadcrumb in sync).
  onOpenFolder: (path) => {
    if (tree) tree.selectPath(path);
  },
  els: {
    gridViewport: $('grid-viewport'),
    gridSizer: $('grid-sizer'),
  },
});

const opener = createOpener({
  onSource: (src) => showViewer(src),
  onError: (err) => {
    statusEl.textContent = `⚠️ ${err.message}`;
  },
});

opener.attachDropzone(emptyEl);
emptyEl.addEventListener('click', () => opener.pick());
$('open-btn').addEventListener('click', () => opener.pick());

// --- top-bar controls -------------------------------------------------------

$('sort').addEventListener('change', (e) => explorer.setSort(e.target.value));

$('toggle-sidebar').addEventListener('click', () => {
  sidebarEl.classList.toggle('collapsed');
  // The content width just changed — re-wrap the grid to fill it.
  if (!viewerEl.classList.contains('hidden')) explorer.relayout();
});

$('crumb-collapse').addEventListener('click', () => {
  if (tree) tree.collapseAll();
});

// --- routing ----------------------------------------------------------------

function showEmpty() {
  if (scanner) scanner.abort();
  viewerEl.classList.add('hidden');
  emptyEl.classList.remove('hidden');
  closePlayer();
  breadcrumbEl.innerHTML = '';
  statusEl.textContent = 'Ready — open a folder to begin';
}

function showViewer(src) {
  if (scanner) scanner.abort();
  source = src;
  emptyEl.classList.add('hidden');
  viewerEl.classList.remove('hidden');
  $('sidebar-title').textContent = src.name;

  explorer.setSource(src);
  explorer.setSort($('sort').value);

  scanner = createScanner(src, {
    onProgress: (total) => {
      statusEl.textContent = `${total.toLocaleString()} files loaded`;
      if (tree) tree.refreshCounts();
      explorer.refreshCounts(); // fill folder-tile counts live
    },
  });
  explorer.setCounts(scanner.counts);

  tree = new FolderTree({
    source: src,
    counts: scanner.counts,
    onSelect: (path) => selectFolder(path),
    els: { viewport: $('tree-viewport'), sizer: $('tree-sizer') },
  });
  tree.init().then(() => selectFolder(''));

  statusEl.textContent = '0 files loaded';
  scanner.start();
}

/** Called when a folder is chosen in the tree (or via breadcrumb). */
function selectFolder(path) {
  explorer.show(path);
  renderBreadcrumb(path);
}

function renderBreadcrumb(path) {
  breadcrumbEl.innerHTML = '';
  const crumb = (label, target) => {
    const a = document.createElement('a');
    a.textContent = label;
    a.onclick = () => tree && tree.selectPath(target);
    return a;
  };
  breadcrumbEl.appendChild(crumb(source ? source.name : 'Home', ''));
  let acc = '';
  for (const part of path ? path.split('/').filter(Boolean) : []) {
    acc = acc ? `${acc}/${part}` : part;
    const sep = document.createElement('span');
    sep.className = 'sep';
    sep.textContent = '›';
    breadcrumbEl.appendChild(sep);
    breadcrumbEl.appendChild(crumb(part, acc));
  }
}

// --- modal player -----------------------------------------------------------

const prevBtn = $('modal-prev');
const nextBtn = $('modal-next');

function openPlayer(blob, name, nav = {}) {
  modalEl.classList.remove('hidden');
  player.play(blob, name);
  prevBtn.disabled = !nav.hasPrev;
  nextBtn.disabled = !nav.hasNext;
}
function closePlayer() {
  modalEl.classList.add('hidden');
  player.clear();
}
prevBtn.addEventListener('click', () => explorer.playPrev());
nextBtn.addEventListener('click', () => explorer.playNext());
$('modal-rotate').addEventListener('click', () => player.rotate());

// Auto-advance: when a clip finishes, play the next one (no-op on the last).
$('video').addEventListener('ended', () => explorer.playNext());
$('modal-close').addEventListener('click', closePlayer);
modalEl.addEventListener('click', (e) => {
  if (e.target === modalEl) closePlayer();
});

document.addEventListener('keydown', (e) => {
  const modalOpen = !modalEl.classList.contains('hidden');
  if (e.key === 'Escape') {
    if (modalOpen) closePlayer();
    else if (!viewerEl.classList.contains('hidden')) showEmpty();
    return;
  }
  if (!modalOpen) return;
  // Detect by physical key (e.code) so the numpad works regardless of NumLock
  // and stays distinct from the dedicated arrow keys.
  switch (e.code) {
    case 'ArrowLeft': // previous file
      e.preventDefault();
      explorer.playPrev();
      break;
    case 'ArrowRight': // next file
      e.preventDefault();
      explorer.playNext();
      break;
    case 'Numpad4': // rewind 3s
      e.preventDefault();
      player.seekBy(-3);
      break;
    case 'Numpad6': // forward 3s
      e.preventDefault();
      player.seekBy(3);
      break;
    case 'KeyR': // rotate 90°
      e.preventDefault();
      player.rotate();
      break;
  }
});

showEmpty();
