import assert from 'node:assert/strict';
import test from 'node:test';
import { readAgahiData } from './agahiGrid.js';

test('Agaahi disk reads are restricted to the bundled data directory', async () => {
  const response = await readAgahiData('/data/agahi/aois.json');
  assert.equal(response.status, 200);
  assert.ok((await response.json()).some(({ aoi }) => aoi === 'fixture'));
  for (const path of [
    '/package.json',
    '/data/agahi/../../../package.json',
    '/data/agahi/%2e%2e/%2e%2e/package.json',
    '/data/agahi/missing.json',
  ])
    assert.equal((await readAgahiData(path)).status, 404, path);
});
