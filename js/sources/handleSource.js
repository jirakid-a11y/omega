// Folder source backed by the File System Access API (Chromium).
//
// This is the preferred source: it enumerates each folder *lazily*, so opening a
// directory tree with tens of thousands of files is instant — we only read a
// folder's entries when the user navigates into it, and only read a file's bytes
// when it's played.

import { isVideo, isHidden } from '../videoTypes.js';

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const join = (rel, name) => (rel ? `${rel}/${name}` : name);

export class HandleSource {
  /** @param {FileSystemDirectoryHandle} rootHandle */
  constructor(rootHandle) {
    this.root = rootHandle;
    this.name = rootHandle.name;
  }

  /** Walk to the directory handle for a relative path. @param {string} rel */
  async _dir(rel) {
    let dir = this.root;
    for (const part of rel ? rel.split('/').filter(Boolean) : []) {
      dir = await dir.getDirectoryHandle(part);
    }
    return dir;
  }

  /**
   * List folders + videos at a relative path. File sizes are NOT read here (that
   * would cost one metadata read per file); the explorer fills them in lazily
   * for visible rows via {@link getFile}.
   * @param {string} rel
   * @returns {Promise<{ path: string, folders: any[], files: any[] }>}
   */
  async list(rel) {
    const dir = await this._dir(rel);
    const folders = [];
    const files = [];
    for await (const [name, handle] of dir.entries()) {
      if (isHidden(name)) continue; // skip hidden / macOS ._ sidecars
      if (handle.kind === 'directory') {
        folders.push({ name, path: join(rel, name) });
      } else if (isVideo(name)) {
        files.push({ name, path: join(rel, name), size: null, _handle: handle });
      }
    }
    folders.sort((a, b) => collator.compare(a.name, b.name));
    files.sort((a, b) => collator.compare(a.name, b.name));
    return { path: rel, folders, files };
  }

  /** Resolve a file entry to a File (for size + playback). @param {any} entry */
  getFile(entry) {
    return entry._handle.getFile();
  }
}

/** Is the File System Access API available in this browser? */
export function hasHandleApi() {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
}
