'use strict';

const fs = require('fs');
const express = require('express');

const { mimeFor } = require('../lib/videoTypes');

/**
 * Parse a single-range HTTP `Range` header against a known resource size.
 * Extracted from the handler so the seeking math is unit-testable.
 *
 * @param {string|undefined} header  e.g. "bytes=1000-" or "bytes=0-1023".
 * @param {number} size              Total resource size in bytes.
 * @returns {{ start: number, end: number } | null | 'unsatisfiable'}
 *   null = no/!bytes range (send whole file); 'unsatisfiable' = 416.
 */
function parseRange(header, size) {
  if (!header) return null;
  const match = /bytes=(\d*)-(\d*)/.exec(header);
  if (!match) return null;
  const start = match[1] ? parseInt(match[1], 10) : 0;
  const end = match[2] ? parseInt(match[2], 10) : size - 1;
  if (Number.isNaN(start) || Number.isNaN(end) || start > end) return 'unsatisfiable';
  if (start >= size || end >= size) return 'unsatisfiable';
  return { start, end };
}

/**
 * Build the API router. Takes the services + config as dependencies so it can be
 * tested against a temp directory without touching real config.
 *
 * @param {Object} deps
 * @param {import('../services/library').Library} deps.library
 * @param {import('../services/browser').DirectoryBrowser} deps.browser
 * @param {import('../config').Config} deps.config
 * @returns {import('express').Router}
 */
function createApiRouter({ library, browser, config }) {
  const router = express.Router();

  router.get('/health', (_req, res) => {
    res.json({ ok: true, defaultDir: config.defaultDir, browseBase: config.browseBase });
  });

  // Browse machine directories to pick a video root (folders only).
  router.get('/browse', async (req, res) => {
    try {
      const start = req.query.path ? String(req.query.path) : config.defaultDir;
      const listing = await browser.listDirs(start);
      res.json(listing);
    } catch (err) {
      res.status(statusFor(err)).json({ error: err.message });
    }
  });

  // List folders + video files inside the chosen root.
  router.get('/list', async (req, res) => {
    try {
      const root = req.query.root ? String(req.query.root) : config.defaultDir;
      const listing = await library.listFolder(root, req.query.path ? String(req.query.path) : '');
      res.json(listing);
    } catch (err) {
      res.status(statusFor(err)).json({ error: err.message, code: err.code });
    }
  });

  // Stream a video with HTTP range support (enables seeking).
  router.get('/video', async (req, res) => {
    let abs, stat;
    try {
      const root = req.query.root ? String(req.query.root) : config.defaultDir;
      ({ abs, stat } = await library.statFile(root, req.query.path));
    } catch (err) {
      return res.status(statusFor(err)).send(err.message);
    }

    const mime = mimeFor(abs);
    const parsed = parseRange(req.headers.range, stat.size);

    if (parsed === 'unsatisfiable') {
      return res.status(416).set('Content-Range', `bytes */${stat.size}`).end();
    }

    if (parsed) {
      const { start, end } = parsed;
      res.status(206).set({
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
        'Content-Type': mime,
      });
      pipeFile(res, abs, { start, end });
    } else {
      res.status(200).set({
        'Content-Length': stat.size,
        'Content-Type': mime,
        'Accept-Ranges': 'bytes',
      });
      pipeFile(res, abs);
    }
  });

  return router;
}

/**
 * Pipe a file (or byte range) to the response, cleaning up the stream if the
 * client disconnects mid-download — otherwise aborted seeks leak descriptors.
 * @param {import('express').Response} res
 * @param {string} abs
 * @param {{ start: number, end: number }} [range]
 */
function pipeFile(res, abs, range) {
  const stream = fs.createReadStream(abs, range);
  stream.on('error', () => res.destroy());
  res.on('close', () => stream.destroy());
  stream.pipe(res);
}

/** Map a service error code to an HTTP status. @param {any} err */
function statusFor(err) {
  switch (err && err.code) {
    case 'INVALID_ROOT':
    case 'INVALID_PATH':
      return 400;
    case 'NOT_FOUND':
      return 404;
    default:
      return 500;
  }
}

module.exports = { createApiRouter, parseRange };
