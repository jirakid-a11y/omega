'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');

/**
 * Centralized configuration, resolved once from the environment.
 *
 * The video root is chosen at runtime from the browser, so there is no single
 * fixed ROOT. Instead we track:
 *   - defaultDir: where the folder picker opens (and the fallback root)
 *   - browseBase: an optional hard sandbox for the picker & chosen roots
 *
 * @typedef {Object} Config
 * @property {number} port
 * @property {string} host       `127.0.0.1` (default) is local-only; `0.0.0.0` exposes on a LAN.
 * @property {string} defaultDir Directory the picker opens at; also used when no root is supplied.
 * @property {string|null} browseBase  If set, the picker and chosen roots may never leave this dir.
 * @property {number} statConcurrency
 * @property {number} listCacheTtlMs
 */

/**
 * Where the picker should open by default: the place that shows all mounted
 * disks (internal + external) so the user can select any of them. `VIDEO_ROOT`
 * always overrides this.
 * @param {string} home
 * @returns {string}
 */
function pickStartDir(home) {
  // macOS mounts every disk (including external drives) under /Volumes.
  if (process.platform === 'darwin' && isDir('/Volumes')) return '/Volumes';
  // Linux external/removable media typically mounts here.
  for (const p of ['/media', '/mnt']) {
    if (isDir(p)) return p;
  }
  return home;
}

/** @param {string} p @returns {boolean} */
function isDir(p) {
  try {
    return fs.statSync(p).isDirectory();
  } catch (_) {
    return false;
  }
}

/** @returns {Config} */
function loadConfig(env = process.env) {
  const home = os.homedir();
  const defaultDir = path.resolve(env.VIDEO_ROOT || pickStartDir(home));
  const browseBase = env.BROWSE_BASE ? path.resolve(env.BROWSE_BASE) : null;

  return {
    port: parseInt(env.PORT, 10) || 3000,
    host: env.HOST || '127.0.0.1',
    defaultDir,
    browseBase,
    statConcurrency: parseInt(env.STAT_CONCURRENCY, 10) || 64,
    listCacheTtlMs:
      env.LIST_CACHE_TTL_MS !== undefined ? parseInt(env.LIST_CACHE_TTL_MS, 10) : 5000,
  };
}

module.exports = { loadConfig };
