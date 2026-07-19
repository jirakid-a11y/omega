# 🎬 Video Viewer

A private, local video viewer and explorer. Open a folder from your computer and
play its videos right in the browser — no uploads, no cloud, everything stays on
your machine.

## Features

- **Native folder picker** — click **Open** (or **Choose Folder**, or drag & drop
  a folder) and your operating system's real file dialog appears. Pick any folder,
  including one on an **external disk**.
- **Fully client-side** — the browser reads the files directly and plays them with
  `URL.createObjectURL`. Seeking works, and nothing is uploaded anywhere.
- **Finder-style layout** — a **folder tree sidebar** (with a live video count per
  folder), and a **thumbnail grid** showing the current folder's **subfolders**
  (click to drill in, with count badges) followed by its videos. Click a tile to
  play it in a lightbox: **Prev/Next** through the folder (‹ › or ← / →,
  auto-advance on end), **rotate** (⟳ or R), **seek ±3s** (numpad 4/6), and
  Esc / backdrop to close.
- **Top-bar controls** — sort (Newest / Oldest / Name A–Z / Z–A) and a **sidebar** toggle.
- **Auto thumbnails** — a poster frame + duration is generated from each video in
  the browser, lazily and only for tiles you can see. Fast to display: an early
  (shallow-seek) frame is grabbed, generation is concurrency-scaled to your CPU,
  results are cached (revisiting a folder is instant), and undecodable files are
  remembered and shown as a "corrupt file" tile without retrying.
- **Live folder counts** — a background scan walks the tree (enumeration only) and
  fills in per-folder counts + a running "N files loaded" total.
- **Scales to large libraries** — the tree, grid, and list are all virtualized
  (only visible cells in the DOM), thumbnail decoding is concurrency-capped, and
  in Chromium folders are read *lazily*.

Supported: `.mp4 .mov .m4v .webm .ogv .mkv .avi .wmv .flv .mpg .mpeg .3gp`
> Playback depends on your browser's codec support. `.mp4`/`.webm`/`.mov` are the
> most reliable; `.mkv`/`.avi` may not play in every browser.

### Browser support

- **Chrome / Edge (Chromium):** uses the **File System Access API**
  (`showDirectoryPicker`) — the native dialog, with lazy per-folder reading.
- **Firefox / Safari:** falls back to a `<input webkitdirectory>` dialog (also
  native) and reads the whole folder tree up front. Works, just less lazy.

## Setup & run

```bash
npm install
npm start
```

Then open **http://localhost:3000** and click **Open** to choose a folder.

> The app needs a *secure context* for the native picker, which `http://localhost`
> provides — so run it via `npm start` rather than opening `index.html` from disk.

### Configuration

| Variable | Default     | Purpose                                          |
| -------- | ----------- | ------------------------------------------------ |
| `PORT`   | `3000`      | Port the static server listens on.               |
| `HOST`   | `127.0.0.1` | Bind address. Set `0.0.0.0` to expose on a LAN.  |

## Develop & test

```bash
npm run dev        # auto-restart on file changes
npm test           # run the test suite (Node's built-in runner, no deps)
npm run typecheck  # type-check via JSDoc + jsconfig.json (needs `npx typescript`)
```

## Project structure

No build step. The frontend is native ES modules; the server is a small static host.

```
server.js              Static host entry point.
public/
  index.html, style.css   First screen (empty state), viewer, status bar.
  js/
    main.js            Wires the opening screen to the viewer + modal; routing.
    open.js            Native folder dialog + drag-and-drop → a folder source.
    sources/
      handleSource.js  File System Access API source (Chromium, lazy).
      treeSource.js    webkitdirectory / dropped-folder source (fallback, eager).
    tree.js            Folder tree sidebar (lazy expand, counts, selection).
    explorer.js        Media view: thumbnail grid + list view + sorting.
    scanner.js         Background recursive video counter (folder counts + total).
    thumbnailer.js     Generates a poster frame + duration from a video File.
    player.js          Plays a File via an object URL (client-side, modal).
    virtualList.js     Reusable fixed-height list virtualizer (tree + list view).
    virtualGrid.js     Reusable fixed-cell grid virtualizer (thumbnail grid).
    pLimit.js          Concurrency limiter (thumbnail decode + date lookups).
    videoTypes.js      Which extensions count as video; the format label.
    format.js          Byte-size formatting.
src/                   Express app (now only used as the static host — see below).
test/                  Unit + integration tests (node:test).
```

### How it works

1. `js/main.js` shows the empty **first screen**.
2. Clicking **Open** / **Choose Folder** / dropping a folder calls `open.js`,
   which opens the OS dialog and builds a **folder source** (`HandleSource` in
   Chromium, `TreeSource` elsewhere).
3. The **sidebar** (`FolderTree`) shows the folder tree; a background `scanner.js`
   fills in per-folder counts and the "N files loaded" total. Selecting a folder
   shows its videos in the **media view** (`Explorer`) as a thumbnail grid (or
   list), sorted per the top-bar control. Thumbnails are generated lazily by
   `thumbnailer.js` for visible tiles only.
4. Clicking a tile asks the source for a `File`, and `Player` plays it in a modal
   via `URL.createObjectURL(file)` — the browser streams it from disk with seeking.

### Note on the `src/` backend

Because the browser's native picker can't hand a server a filesystem path, the
app is now entirely client-side. The Express server under `src/` is used only to
**serve the static page** over `localhost`. Its `/api/browse`, `/api/list`, and
`/api/video` endpoints (and `services/`, `lib/`) are **legacy and unused** by the
app — kept for now, but safe to remove if you won't build server-side features.
(Their tests still run, which is why the suite covers them.)

### Where to extend

- **New video formats:** add one line to `public/js/videoTypes.js`.
- **Grid/gallery view, sort, zoom, status details:** build on the top bar and
  viewer in `index.html` + `explorer.js` (the reference's full layout).
- **Remember the last folder:** persist the Chromium `FileSystemDirectoryHandle`
  in IndexedDB and re-request permission on the next visit.
