'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { createApp } = require('../src/app');

/** Start the app on an ephemeral port and return { base, close }. */
async function startApp(config) {
  const { app } = createApp({
    port: 0,
    host: '127.0.0.1',
    statConcurrency: 8,
    listCacheTtlMs: 0,
    browseBase: null,
    ...config,
  });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();
  return { base: `http://127.0.0.1:${port}`, close: () => new Promise((r) => server.close(r)) };
}

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vv-app-'));
  fs.mkdirSync(path.join(root, 'Sub'));
  fs.writeFileSync(path.join(root, 'clip.mp4'), Buffer.from('0123456789')); // 10 bytes
  return root;
}

const q = encodeURIComponent;

test('GET /api/browse lists subfolders of the default dir', async () => {
  const root = fixture();
  const { base, close } = await startApp({ defaultDir: root });
  try {
    const res = await fetch(`${base}/api/browse`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.path, root);
    assert.ok(body.dirs.some((d) => d.name === 'Sub'));
  } finally {
    await close();
  }
});

test('GET /api/list uses the root query param', async () => {
  const root = fixture();
  const { base, close } = await startApp({ defaultDir: os.tmpdir() });
  try {
    const res = await fetch(`${base}/api/list?root=${q(root)}&path=`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.root, root);
    assert.equal(body.files[0].name, 'clip.mp4');
  } finally {
    await close();
  }
});

test('GET /api/list with a bad root returns 400 + INVALID_ROOT code', async () => {
  const { base, close } = await startApp({ defaultDir: os.tmpdir() });
  try {
    const res = await fetch(`${base}/api/list?root=${q('/no/such/dir/xyz')}&path=`);
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.code, 'INVALID_ROOT');
  } finally {
    await close();
  }
});

test('GET /api/list ../ traversal cannot escape the chosen root', async () => {
  const root = fixture();
  const { base, close } = await startApp({ defaultDir: root });
  try {
    const res = await fetch(`${base}/api/list?root=${q(root)}&path=${q('../../..')}`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.root, root); // collapsed back to our root, not a parent
    assert.ok(body.files.some((f) => f.name === 'clip.mp4'));
  } finally {
    await close();
  }
});

test('GET /api/video honours Range and returns 206 with the right slice', async () => {
  const root = fixture();
  const { base, close } = await startApp({ defaultDir: root });
  try {
    const res = await fetch(`${base}/api/video?root=${q(root)}&path=clip.mp4`, {
      headers: { Range: 'bytes=2-4' },
    });
    assert.equal(res.status, 206);
    assert.equal(res.headers.get('content-range'), 'bytes 2-4/10');
    assert.equal(await res.text(), '234');
  } finally {
    await close();
  }
});

test('GET /api/video without Range returns the whole file', async () => {
  const root = fixture();
  const { base, close } = await startApp({ defaultDir: root });
  try {
    const res = await fetch(`${base}/api/video?root=${q(root)}&path=clip.mp4`);
    assert.equal(res.status, 200);
    assert.equal(await res.text(), '0123456789');
  } finally {
    await close();
  }
});

test('GET /api/health reports ok', async () => {
  const root = fixture();
  const { base, close } = await startApp({ defaultDir: root });
  try {
    const res = await fetch(`${base}/api/health`);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.defaultDir, root);
  } finally {
    await close();
  }
});
