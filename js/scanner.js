// Background recursive counter. Walks the whole chosen folder tree (enumeration
// only — never reads file contents) counting video files per folder, and reports
// a running total. Powers the sidebar folder counts and the "N files loaded"
// status. Concurrency-capped and abortable (a new Open cancels the old scan).

import { pLimit } from './pLimit.js';

/**
 * @param {{ list: (rel: string) => Promise<{folders: any[], files: any[]}> }} source
 * @param {{ onProgress?: (total: number, counts: Map<string, number>) => void, concurrency?: number }} [opts]
 */
export function createScanner(source, { onProgress = () => {}, concurrency = 8 } = {}) {
  const counts = new Map(); // folder path -> recursive video count
  const limit = pLimit(concurrency);
  let total = 0;
  let aborted = false;
  let scheduled = false;

  // Throttle progress callbacks to once per frame.
  const ping = () => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      if (!aborted) onProgress(total, counts);
    });
  };

  // Add n to a folder and every ancestor, giving live recursive counts.
  const bump = (path, n) => {
    let p = path;
    for (;;) {
      counts.set(p, (counts.get(p) || 0) + n);
      if (p === '') break;
      const i = p.lastIndexOf('/');
      p = i >= 0 ? p.slice(0, i) : '';
    }
  };

  async function walk(rel) {
    if (aborted) return;
    let listing;
    try {
      listing = await source.list(rel);
    } catch (_) {
      return;
    }
    if (aborted) return;
    if (listing.files.length) {
      total += listing.files.length;
      bump(rel, listing.files.length);
      ping();
    }
    await Promise.all(listing.folders.map((f) => limit(() => walk(f.path))));
  }

  return {
    counts,
    start() {
      walk('').then(() => !aborted && onProgress(total, counts));
    },
    abort() {
      aborted = true;
    },
  };
}
