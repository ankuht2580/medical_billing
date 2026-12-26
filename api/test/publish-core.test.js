import assert from 'node:assert/strict';
import test from 'node:test';
import { pharmacies } from '../../src/data.js';
import { contentHash, describePublisher, publishStock, readPrincipal } from '../src/publish-core.js';

const [hospital, retail] = pharmacies;
const env = { PHARMACY_PUBLISHERS: JSON.stringify({ 'GitHub:Ankuht2580': [hospital.id] }) };
const principal = { identityProvider: 'github', userDetails: 'ankuht2580', userRoles: ['anonymous', 'authenticated'] };
const now = new Date('2026-12-26T20:00:00Z');

function memoryStore(files) {
  const store = {
    files: { ...files },
    archived: [],
    writes: [],
    async read(id) {
      return store.files[id] ? { text: store.files[id], etag: `"etag-${id}"` } : null;
    },
    async archive(id, text, stamp) {
      store.archived.push({ id, text, stamp });
    },
    async write(id, text, etag) {
      store.writes.push({ id, etag });
      store.files[id] = text;
    },
  };
  return store;
}

const request = (overrides = {}) => ({
  principal,
  id: hospital.id,
  body: { baseHash: contentHash(hospital), medicines: hospital.medicines.map((item, index) => index ? item : { ...item, quantity: 3 }) },
  env,
  store: memoryStore({ [hospital.id]: `${JSON.stringify(hospital, null, 2)}\n`, [retail.id]: JSON.stringify(retail) }),
  now,
  ...overrides,
});

test('reads the Static Web Apps principal and lists only allowlisted stores', () => {
  const header = Buffer.from(JSON.stringify(principal)).toString('base64');
  assert.deepEqual(readPrincipal(header), principal);
  assert.equal(readPrincipal('not-base64-json'), null);
  assert.deepEqual(describePublisher({ principal, env }).body.pharmacyIds, [hospital.id]);
  assert.equal(describePublisher({ principal: null, env }).status, 401);
});

test('an authorized publisher replaces the stock, keeps the profile, dates it in India, and backs up the old file', async () => {
  const input = request();
  input.body.medicines[1] = { ...input.body.medicines[1], note: '<script>', license: 'changed' };
  const result = await publishStock(input);
  assert.equal(result.status, 200);
  const saved = JSON.parse(input.store.files[hospital.id]);
  assert.deepEqual(saved, result.body.pharmacy);
  assert.equal(saved.updated, '2026-12-27');
  assert.equal(saved.license, hospital.license);
  assert.equal(saved.medicines[0].quantity, 3);
  assert.equal(Object.hasOwn(saved.medicines[1], 'note'), false);
  assert.deepEqual(input.store.writes, [{ id: hospital.id, etag: `"etag-${hospital.id}"` }]);
  assert.equal(input.store.archived[0].text, `${JSON.stringify(hospital, null, 2)}\n`);
  assert.match(input.store.archived[0].stamp, /^2026-12-21_2026-12-26T20-00-00-000Z$/);
});

test('requests are rejected without writing when unauthorized, stale, or invalid', async () => {
  const cases = [
    [{ principal: null }, 401],
    [{ id: retail.id }, 403],
    [{ principal: { ...principal, userDetails: 'someone-else' } }, 403],
    [{ body: { baseHash: contentHash(retail), medicines: hospital.medicines } }, 409],
    [{ body: { baseHash: contentHash(hospital), medicines: [{ ...hospital.medicines[0], quantity: -1 }] } }, 400],
    [{ body: { baseHash: contentHash(hospital), medicines: [] } }, 400],
    [{ body: { medicines: hospital.medicines } }, 400],
  ];
  for (const [overrides, status] of cases) {
    const input = request(overrides);
    const result = await publishStock(input);
    assert.equal(result.status, status, JSON.stringify(overrides));
    assert.deepEqual([input.store.writes, input.store.archived], [[], []]);
  }
});

test('a concurrent change detected by the blob ETag becomes a conflict', async () => {
  const input = request();
  input.store.write = async () => { throw Object.assign(new Error('Precondition failed'), { statusCode: 412 }); };
  assert.equal((await publishStock(input)).status, 409);
});
