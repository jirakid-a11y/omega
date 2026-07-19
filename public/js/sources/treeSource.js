// Folder source for browsers without the File System Access API (Firefox,
// Safari). Built from either a <input webkitdirectory> FileList or a dropped
// directory entry. Unlike HandleSource this reads the whole tree up front, so
// it's the fallback — good for normal libraries, heavier for enormous ones.

import { isVideo, isHidden } from '../videoTypes.js';

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const join = (rel, name) => (rel ? `${rel}/${name}` : name);

/** @typedef {{ dirs: Set<string>, files: Map<string, File> }} Node */

export class TreeSource {
  /** @param {string} name @param {Map<string, Node>} map keyed by relative dir path */
  constructor(name, map) {
    this.name = name;
    this._map = map;
  }

  /** @param {string} rel */
  list(rel) {
    const node = this._map.get(rel) || { dirs: new Set(), files: new Map() };
    const folders = [...node.dirs].map((n) => ({ name: n, path: join(rel, n) }));
    const files = [...node.files.entries()].map(([n, f]) => ({
      name: n,
      path: join(rel, n),
      size: f.size,
      _file: f,
    }));
    folders.sort((a, b) => collator.compare(a.name, b.name));
    files.sort((a, b) => collator.compare(a.name, b.name));
    return Promise.resolve({ path: rel, folders, files });
  }

  /** @param {any} entry */
  getFile(entry) {
    return Promise.resolve(entry._file);
  }

  /** Build from a webkitdirectory <input>'s FileList. @param {FileList} fileList */
  static fromFileList(fileList) {
    const map = newMap();
    const arr = Array.from(fileList);
    const rootName = arr.length ? arr[0].webkitRelativePath.split('/')[0] || 'Folder' : 'Folder';
    for (const f of arr) {
      if (!isVideo(f.name)) continue;
      const parts = f.webkitRelativePath.split('/').slice(1); // drop the root segment
      // Skip hidden files and anything inside a hidden folder (incl. macOS ._ sidecars).
      if (parts.some(isHidden)) continue;
      const fileName = parts.pop();
      addFile(map, parts, fileName, f);
    }
    return new TreeSource(rootName, map);
  }

  /** Build from a dropped directory (webkitGetAsEntry). @param {any} dirEntry */
  static async fromEntry(dirEntry) {
    const map = newMap();
    const walk = async (entry, rel) => {
      const entries = await readAllEntries(entry.createReader());
      for (const e of entries) {
        if (isHidden(e.name)) continue; // skip hidden / macOS ._ sidecars
        if (e.isDirectory) {
          map.get(rel).dirs.add(e.name);
          ensure(map, join(rel, e.name));
          await walk(e, join(rel, e.name));
        } else if (isVideo(e.name)) {
          map.get(rel).files.set(e.name, await fileOf(e));
        }
      }
    };
    await walk(dirEntry, '');
    return new TreeSource(dirEntry.name, map);
  }
}

// --- helpers ---------------------------------------------------------------

function newMap() {
  const map = new Map();
  ensure(map, '');
  return map;
}

/** @param {Map<string, Node>} map @param {string} rel */
function ensure(map, rel) {
  if (!map.has(rel)) map.set(rel, { dirs: new Set(), files: new Map() });
  return map.get(rel);
}

/** @param {Map<string, Node>} map @param {string[]} dirParts @param {string} fileName @param {File} file */
function addFile(map, dirParts, fileName, file) {
  let rel = '';
  for (const seg of dirParts) {
    ensure(map, rel).dirs.add(seg);
    rel = join(rel, seg);
    ensure(map, rel);
  }
  ensure(map, rel).files.set(fileName, file);
}

/** Read every batch from a DirectoryReader. @param {any} reader */
function readAllEntries(reader) {
  return new Promise((resolve, reject) => {
    const out = [];
    const step = () =>
      reader.readEntries((batch) => {
        if (!batch.length) resolve(out);
        else {
          out.push(...batch);
          step();
        }
      }, reject);
    step();
  });
}

/** @param {any} entry */
function fileOf(entry) {
  return new Promise((resolve, reject) => entry.file(resolve, reject));
}
