'use strict';

const fs = require('fs');
const path = require('path');

const { isWithin } = require('../lib/paths');
const { httpError } = require('../lib/errors');

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/**
 * Lists directories anywhere on the machine so the user can pick a video root
 * from the browser. Unlike the Library (which is sandboxed to a chosen root),
 * this navigates arbitrary absolute paths — optionally fenced by BROWSE_BASE
 * for safe network deployments.
 *
 * @typedef {{ path: string, parent: string|null, dirs: {name: string, path: string}[] }} DirListing
 */
class DirectoryBrowser {
  /** @param {{ browseBase?: string|null }} [opts] */
  constructor({ browseBase = null } = {}) {
    this.browseBase = browseBase ? path.resolve(browseBase) : null;
  }

  /** @param {string} abs @returns {boolean} */
  _allowed(abs) {
    return !this.browseBase || isWithin(this.browseBase, abs);
  }

  /**
   * List the subdirectories of an absolute path (directories only), plus the
   * parent directory to navigate upward.
   * @param {string} absPath
   * @returns {Promise<DirListing>}
   * @throws {Error & { code: string }} 'INVALID_PATH' | 'NOT_FOUND'
   */
  async listDirs(absPath) {
    const abs = path.resolve(absPath || path.sep);
    if (!this._allowed(abs)) throw httpError('Folder not allowed', 'INVALID_PATH');

    let stat;
    try {
      stat = await fs.promises.stat(abs);
    } catch (_) {
      throw httpError('Cannot open folder', 'NOT_FOUND');
    }
    if (!stat.isDirectory()) throw httpError('Not a folder', 'NOT_FOUND');

    let entries;
    try {
      entries = await fs.promises.readdir(abs, { withFileTypes: true });
    } catch (_) {
      throw httpError('Cannot read folder (permission denied?)', 'NOT_FOUND');
    }

    const dirs = [];
    for (const e of entries) {
      if (e.name.startsWith('.')) continue; // skip hidden
      let isDir = e.isDirectory();
      // Follow symlinks that point at directories (common in media libraries).
      if (!isDir && e.isSymbolicLink()) {
        try {
          isDir = (await fs.promises.stat(path.join(abs, e.name))).isDirectory();
        } catch (_) {
          isDir = false;
        }
      }
      if (isDir) dirs.push({ name: e.name, path: path.join(abs, e.name) });
    }
    dirs.sort((a, b) => collator.compare(a.name, b.name));

    const parentAbs = path.dirname(abs);
    const parent = parentAbs !== abs && this._allowed(parentAbs) ? parentAbs : null;

    return { path: abs, parent, dirs };
  }
}

module.exports = { DirectoryBrowser };
