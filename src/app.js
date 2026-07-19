'use strict';

const path = require('path');
const express = require('express');

const { Library } = require('./services/library');
const { DirectoryBrowser } = require('./services/browser');
const { createApiRouter } = require('./routes/api');

/**
 * Application factory. Builds a fully-wired Express app but does NOT listen —
 * that keeps it importable from tests and from alternative entry points.
 *
 * @param {import('./config').Config} config
 * @returns {{ app: import('express').Express, library: Library, browser: DirectoryBrowser }}
 */
function createApp(config) {
  const app = express();

  const library = new Library({
    statConcurrency: config.statConcurrency,
    listCacheTtlMs: config.listCacheTtlMs,
    browseBase: config.browseBase,
  });
  const browser = new DirectoryBrowser({ browseBase: config.browseBase });

  app.use('/api', createApiRouter({ library, browser, config }));
  // Serve the frontend with no caching so edits always show up on a plain
  // refresh (this is a local tool; the assets are tiny).
  app.use(
    express.static(path.join(__dirname, '..', 'public'), {
      etag: false,
      lastModified: false,
      setHeaders: (res) => res.setHeader('Cache-Control', 'no-store'),
    })
  );

  return { app, library, browser };
}

module.exports = { createApp };
