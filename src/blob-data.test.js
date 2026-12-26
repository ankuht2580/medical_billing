import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'vite';
import { pharmacies, sampleDirectory } from './data.js';

test('configured Blob source loads independent store data and never falls back after a failed read', async (t) => {
  const saved = process.env.VITE_BLOB_CONTAINER_URL;
  process.env.VITE_BLOB_CONTAINER_URL = 'https://example.invalid/demo/';
  t.after(() => {
    if (saved === undefined) delete process.env.VITE_BLOB_CONTAINER_URL;
    else process.env.VITE_BLOB_CONTAINER_URL = saved;
  });
  const server = await createServer({ configFile: false, server: { middlewareMode: true, ws: false } });
  t.after(() => server.close());
  const [hospital] = pharmacies;
  const changed = { ...hospital, updated: '2026-12-26' };
  const fixtures = { 'directory.json': sampleDirectory, [`${hospital.id}.json`]: changed };
  const requests = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.origin, 'https://example.invalid');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.cache, 'no-cache');
    const file = fixtures[url.pathname.slice('/demo/'.length)];
    return file ? Response.json(file) : new Response(null, { status: 404 });
  });
  const blob = await server.ssrLoadModule('/src/blob-data.js');
  assert.equal(blob.hasBlobSource, true);
  assert.deepEqual(await blob.loadDirectory(), sampleDirectory);
  assert.deepEqual(await blob.loadPharmacy(hospital.id), changed);
  await assert.rejects(blob.loadPharmacy('hazratganj-medicines'), /HTTP 404/);
  assert.deepEqual(requests.mock.calls.map(({ arguments: [url] }) => url.pathname), [
    '/demo/directory.json', '/demo/gomti-care.json', '/demo/hazratganj-medicines.json',
  ]);
});
