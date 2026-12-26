import assert from 'node:assert/strict';
import test from 'node:test';
import { pharmacies, sampleDirectory } from './data.js';
import { normalizeMobile, validateDirectory, validatePharmacy, withMedicines } from '../api/shared/registry.js';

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

test('drafts replace the medicine list without changing published data', () => {
  const [published] = pharmacies;
  const [first, ...rest] = published.medicines;
  const draft = withMedicines(published, [{ ...first, quantity: 0 }, ...rest]);
  assert.equal(draft.medicines[0].quantity, 0);
  assert.notEqual(first.quantity, 0);
  assert.equal(draft.updated, published.updated);
  assert.throws(() => withMedicines(published, []), /at least one medicine/);
  assert.throws(() => withMedicines(published, [{ ...first, quantity: -1 }]), /Invalid pharmacy/);
});
