import assert from 'node:assert/strict';
import test from 'node:test';
import { pharmacies, sampleDirectory } from './data.js';
import { applyQuantities, normalizeMobile, validateDirectory, validatePharmacy } from './registry.js';

test('demo lookup maps a normalized mobile to its assigned stores', () => {
  const { demoOwners } = validateDirectory(sampleDirectory);
  const mobile = normalizeMobile('+91 00000-00003');
  assert.deepEqual(demoOwners.find((entry) => entry.mobile === mobile).pharmacyIds, ['gomti-care', 'ganga-health']);
  assert.throws(() => validateDirectory({
    ...sampleDirectory,
    demoOwners: [{ mobile, pharmacyIds: ['missing-store'] }],
  }), /Invalid directory/);
  assert.throws(() => validateDirectory({
    ...sampleDirectory,
    demoOwners: [{ mobile: '9999999999', pharmacyIds: ['gomti-care'] }],
  }), /Invalid directory/);
});

test('hospital data requires valid prices and a real publication date', () => {
  const [hospital, retail] = pharmacies;
  assert.doesNotThrow(() => validatePharmacy(retail, retail.id));
  assert.throws(() => validatePharmacy({ ...hospital, updated: '2026-02-30' }, hospital.id), /Invalid pharmacy/);
  const [first, ...others] = hospital.medicines;
  assert.throws(() => validatePharmacy({ ...hospital, medicines: [{ ...first, ptr: null }, ...others] }, hospital.id), /Invalid pharmacy/);
  assert.throws(() => validatePharmacy(hospital, retail.id), /Invalid pharmacy/);
});

test('draft changes are isolated from published stock and reject missing or negative quantities', () => {
  const [published] = pharmacies;
  const [first] = published.medicines;
  const quantities = Object.fromEntries(published.medicines.map(({ id, quantity }) => [id, quantity]));
  const draft = applyQuantities(published, { ...quantities, [first.id]: 0 });
  assert.equal(draft.medicines[0].quantity, 0);
  assert.notEqual(first.quantity, 0);
  assert.equal(draft.updated, published.updated);
  assert.throws(() => applyQuantities(published, {}), /whole pack count/);
  assert.throws(() => applyQuantities(published, { ...quantities, [first.id]: -1 }), /whole pack count/);
});
