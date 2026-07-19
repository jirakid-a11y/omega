'use strict';

const { loadConfig } = require('./src/config');
const { createApp } = require('./src/app');

// Thin entry point: load config, build the app, start listening.
const config = loadConfig();
const { app } = createApp(config);

app.listen(config.port, config.host, () => {
  const shown = config.host === '0.0.0.0' ? 'localhost' : config.host;
  console.log(`\n  🎬  Video viewer running at  http://${shown}:${config.port}`);
  console.log('  📂  Open the page, then click "Open" to choose a folder from your computer.\n');
});
