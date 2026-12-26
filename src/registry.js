const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const phone = /^0\d{9}$/;
const text = (value) => typeof value === 'string' && value.trim() !== '';
const price = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
export const isQuantity = (value) => Number.isSafeInteger(value) && value >= 0;
export const isSlug = (value) => typeof value === 'string' && slug.test(value);
export const normalizeMobile = (value) => value.trim().replace(/[\s-]/g, '').replace(/^\+91(?=\d{10}$)/, '');
export const isDemoMobile = (value) => phone.test(value);
export const validDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

export function validateDirectory(data) {
  if (!Array.isArray(data?.pharmacies) || !data.pharmacies.length ||
      !data.pharmacies.every((entry) => isSlug(entry?.id) && text(entry.name)) ||
      new Set(data.pharmacies.map(({ id }) => id)).size !== data.pharmacies.length ||
      !Array.isArray(data.demoOwners) ||
      !data.demoOwners.every((entry) => typeof entry?.mobile === 'string' && isDemoMobile(entry.mobile) &&
        Array.isArray(entry.pharmacyIds) && entry.pharmacyIds.length &&
        entry.pharmacyIds.every((id) => data.pharmacies.some((pharmacy) => pharmacy.id === id))) ||
      new Set(data.demoOwners.map(({ mobile }) => mobile)).size !== data.demoOwners.length) {
    throw new Error('Invalid directory.json schema.');
  }
  return data;
}

export function validatePharmacy(data, id) {
  if (!data || !isSlug(id) || data.id !== id || !['Retail', 'Hospital-attached'].includes(data.type) ||
      !['name', 'license', 'address', 'pharmacist', 'registration'].every((key) => text(data[key])) ||
      !validDate(data.updated) || !Array.isArray(data.medicines) ||
      !data.medicines.every((item) => text(item?.id) &&
        ['brand', 'generic', 'strength', 'pack'].every((key) => text(item[key])) &&
        isQuantity(item.quantity) && (data.type !== 'Hospital-attached' ||
          (text(item.manufacturer) && price(item.ptr) && price(item.ptc)))) ||
      new Set(data.medicines.map((item) => item.id)).size !== data.medicines.length) {
    throw new Error(`Invalid pharmacy JSON for ${id}.`);
  }
  return data;
}

export function applyQuantities(pharmacy, quantities) {
  if (!quantities || !pharmacy.medicines.every(({ id }) =>
    Object.hasOwn(quantities, id) && isQuantity(quantities[id]))) {
    throw new Error('Enter a non-negative whole pack count for each medicine.');
  }
  return {
    ...pharmacy,
    medicines: pharmacy.medicines.map((item) => ({ ...item, quantity: quantities[item.id] })),
  };
}
