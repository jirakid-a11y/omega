'use strict';

const path = require('path');

/**
 * Single source of truth for which files count as videos and how we label them
 * to the browser. Adding a format is a one-line change here.
 */

/** MIME type per extension. Keys double as the set of supported extensions. */
const MIME = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.ogv': 'video/ogg',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.wmv': 'video/x-ms-wmv',
  '.flv': 'video/x-flv',
  '.mpg': 'video/mpeg',
  '.mpeg': 'video/mpeg',
  '.3gp': 'video/3gpp',
};

const VIDEO_EXTS = new Set(Object.keys(MIME));

/** @param {string} filename @returns {boolean} */
function isVideo(filename) {
  return VIDEO_EXTS.has(path.extname(filename).toLowerCase());
}

/** @param {string} filename @returns {string} Best-guess MIME, generic fallback. */
function mimeFor(filename) {
  return MIME[path.extname(filename).toLowerCase()] || 'application/octet-stream';
}

module.exports = { MIME, VIDEO_EXTS, isVideo, mimeFor };
