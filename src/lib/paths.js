'use strict';

const path = require('path');

/**
 * Resolve a client-supplied relative path to an absolute path that is
 * *guaranteed* to live inside `root`.
 *
 * This is the security core of the app: every filesystem access inside a chosen
 * root flows through here, so a bug here is a path-traversal vulnerability. It
 * is intentionally small and heavily unit-tested (see test/paths.test.js).
 *
 * @param {string} root    Absolute root directory. Requests can never escape it.
 * @param {string} relPath Untrusted relative path from the client.
 * @returns {string|null}  Absolute path inside root, or null if it escapes / is invalid.
 */
function safeResolve(root, relPath) {
  if (typeof relPath !== 'string') relPath = '';
  // Strip any leading ../ segments before resolving, then verify containment.
  const clean = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
  const abs = path.resolve(root, clean);
  if (!isWithin(root, abs)) return null;
  return abs;
}

/**
 * True if `abs` is `base` itself or lives underneath it. Used both for the
 * per-root sandbox and for the optional BROWSE_BASE restriction on the picker.
 * @param {string} base Absolute base directory.
 * @param {string} abs  Absolute path to test.
 * @returns {boolean}
 */
function isWithin(base, abs) {
  return abs === base || abs.startsWith(base + path.sep);
}

/**
 * Parent of a relative path using forward-slash (URL/browser) semantics.
 * `"a/b/c" -> "a/b"`, `"a" -> ""`, `"" -> ""`.
 * @param {string} relPath
 * @returns {string}
 */
function parentOf(relPath) {
  if (!relPath) return '';
  return relPath.split('/').filter(Boolean).slice(0, -1).join('/');
}

module.exports = { safeResolve, isWithin, parentOf };
