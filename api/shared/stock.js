import { isQuantity } from './registry.js';

export const HOSPITAL = 'Hospital-attached';
export const LOW_STOCK_MAX = 10;
export const MAX_ROWS = 2000;
export const STATUSES = ['In stock', 'Low stock', 'Out of stock'];
export const statusOf = (quantity) => quantity === 0 ? STATUSES[2] : quantity <= LOW_STOCK_MAX ? STATUSES[1] : STATUSES[0];

const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const MAX_TEXT = 120;

export const FIELDS = [
  { key: 'id', title: 'Medicine ID', aliases: ['medicineid', 'id'] },
  { key: 'brand', title: 'Brand', aliases: ['brand', 'brandname', 'medicine', 'medicinename'], required: true },
  { key: 'generic', title: 'Generic name', aliases: ['genericname', 'generic'], required: true },
  { key: 'strength', title: 'Strength', aliases: ['strength'], required: true },
  { key: 'manufacturer', title: 'Manufacturer', aliases: ['manufacturer'], hospital: true },
  { key: 'pack', title: 'Pack', aliases: ['pack', 'packsize'], required: true },
  { key: 'quantity', title: 'Quantity (packs)', aliases: ['quantitypacks', 'quantity', 'qty', 'stock', 'availablepacks'], required: true },
  { key: 'ptr', title: 'PTR (INR)', aliases: ['ptrinr', 'ptr', 'purchaseprice'], hospital: true },
  { key: 'ptc', title: 'PTC (INR)', aliases: ['ptcinr', 'ptc', 'patientprice'], hospital: true },
];

export const fieldsFor = (type) => FIELDS.filter((field) => !field.hospital || type === HOSPITAL);
const titleOf = Object.fromEntries(FIELDS.map(({ key, title }) => [key, title]));
const normalizeHeader = (value) => String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const fieldForHeader = (value) => FIELDS.find(({ aliases }) => aliases.includes(normalizeHeader(value)))?.key ?? null;
const isBlank = (value) => value === null || value === undefined || String(value).trim() === '';

function textOf(value) {
  if (value instanceof Date) return { error: 'looks like a date. Format this column as Text in Excel.' };
  return { value: isBlank(value) ? '' : String(value).trim() };
}

function quantityOf(value) {
  const parsed = typeof value === 'number' ? value
    : typeof value === 'string' && /^\d+$/.test(value.replace(/[,\s]/g, '')) ? Number(value.replace(/[,\s]/g, '')) : NaN;
  return isQuantity(parsed) ? { value: parsed } : { error: 'must be a whole number of packs, 0 or more.' };
}

function priceOf(value) {
  let parsed = NaN;
  if (typeof value === 'number') parsed = value;
  else if (typeof value === 'string') {
    const cleaned = value.replace(/[₹,\s]/g, '').replace(/^rs\.?/i, '');
    if (/^\d+(\.\d{1,2})?$/.test(cleaned)) parsed = Number(cleaned);
  }
  const cents = Math.round(parsed * 100);
  return Number.isFinite(parsed) && parsed >= 0 && Math.abs(cents - parsed * 100) < 1e-6
    ? { value: cents / 100 }
    : { error: 'must be an amount in rupees with up to 2 decimal places.' };
}

function generatedId(item, taken) {
  const base = `${item.brand}-${item.strength}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'medicine';
  let candidate = base;
  for (let suffix = 2; taken.has(candidate); suffix++) candidate = `${base}-${suffix}`;
  return candidate;
}

// Rows are `{ line, values }`, where `line` is the row number shown to the user.
export function normalizeMedicines(rows, type) {
  const hospital = type === HOSPITAL;
  const errors = [];
  const medicines = [];
  if (!rows.length) errors.push({ message: 'Add at least one medicine.' });
  if (rows.length > MAX_ROWS) {
    return { medicines, errors: [{ message: `A stock list can have at most ${MAX_ROWS} medicines.` }] };
  }
  const explicitIds = new Set(rows.map(({ values }) => textOf(values.id).value).filter(Boolean));
  const used = new Set();
  for (const { line, values } of rows) {
    const rowErrors = [];
    const fail = (key, message) => rowErrors.push({ line, column: titleOf[key], message: `${titleOf[key]} ${message}` });
    const item = {};
    const id = textOf(values.id).value ?? '';
    if (id && !ID_PATTERN.test(id)) fail('id', 'can use only letters, numbers, hyphens, and underscores (up to 64).');
    else if (id && used.has(id)) fail('id', `"${id}" is used by more than one row.`);
    for (const key of ['brand', 'generic', 'strength', ...(hospital ? ['manufacturer'] : []), 'pack']) {
      const result = textOf(values[key]);
      if (result.error) fail(key, result.error);
      else if (!result.value) fail(key, 'is required.');
      else if (result.value.length > MAX_TEXT) fail(key, `must be ${MAX_TEXT} characters or fewer.`);
      else item[key] = result.value;
    }
    const quantity = quantityOf(values.quantity);
    if (quantity.error) fail('quantity', quantity.error); else item.quantity = quantity.value;
    if (hospital) {
      for (const key of ['ptr', 'ptc']) {
        const result = priceOf(values[key]);
        if (result.error) fail(key, result.error); else item[key] = result.value;
      }
    }
    if (rowErrors.length) {
      errors.push(...rowErrors);
      continue;
    }
    const finalId = id || generatedId(item, new Set([...explicitIds, ...used]));
    used.add(finalId);
    const ordered = { id: finalId, brand: item.brand, generic: item.generic, strength: item.strength };
    if (hospital) ordered.manufacturer = item.manufacturer;
    Object.assign(ordered, { pack: item.pack, quantity: item.quantity });
    if (hospital) Object.assign(ordered, { ptr: item.ptr, ptc: item.ptc });
    medicines.push(ordered);
  }
  return { medicines: errors.length ? [] : medicines, errors };
}

export function parseStockSheet(sheet, type) {
  const headerIndex = sheet.slice(0, 10).findIndex((row) => row.map(fieldForHeader).filter(Boolean).length >= 3);
  if (headerIndex < 0) {
    return { medicines: [], rowCount: 0, notices: [], errors: [{ message: 'No header row found. Start from the downloaded Excel template.' }] };
  }
  const keys = sheet[headerIndex].map(fieldForHeader);
  const errors = [];
  const notices = [];
  const duplicate = keys.find((key, index) => key && keys.indexOf(key) !== index);
  if (duplicate) errors.push({ message: `The "${titleOf[duplicate]}" column appears more than once.` });
  const missing = fieldsFor(type).filter(({ key, required, hospital }) => (required || hospital) && !keys.includes(key));
  if (missing.length) errors.push({ message: `Missing column${missing.length > 1 ? 's' : ''}: ${missing.map(({ title }) => title).join(', ')}.` });
  const ignoredHospital = type !== HOSPITAL && FIELDS.some(({ key, hospital }) => hospital && keys.includes(key));
  if (ignoredHospital) notices.push('Manufacturer and price columns are ignored for retail pharmacies.');
  const unknown = sheet[headerIndex].filter((title, index) => !keys[index] && !isBlank(title));
  if (unknown.length) notices.push(`Ignored column${unknown.length > 1 ? 's' : ''}: ${unknown.join(', ')}.`);
  if (errors.length) return { medicines: [], rowCount: 0, notices, errors };
  const allowed = new Set(fieldsFor(type).map(({ key }) => key));
  const rows = sheet.slice(headerIndex + 1)
    .map((row, index) => ({
      line: headerIndex + index + 2,
      values: Object.fromEntries(keys.map((key, column) => [key, row[column]]).filter(([key]) => key && allowed.has(key))),
    }))
    .filter(({ values }) => Object.values(values).some((value) => !isBlank(value)));
  return { ...normalizeMedicines(rows, type), rowCount: rows.length, notices };
}

export function stockToSheet(pharmacy) {
  const fields = fieldsFor(pharmacy.type);
  const header = fields.map(({ title }) => ({ value: title, fontWeight: 'bold', backgroundColor: '#FFE08A' }));
  const rows = pharmacy.medicines.map((medicine) => fields.map(({ key }) => {
    const value = medicine[key];
    if (key === 'ptr' || key === 'ptc') return { value, type: Number, format: '0.00' };
    if (key === 'quantity') return { value, type: Number };
    return { value: String(value ?? ''), type: String };
  }));
  return { data: [header, ...rows], columns: fields.map(({ key }) => ({ width: ['brand', 'generic', 'manufacturer'].includes(key) ? 26 : key === 'pack' ? 22 : 15 })) };
}

export function diffStock(before, after) {
  const previous = new Map(before.map((item) => [item.id, item]));
  const next = new Set(after.map(({ id }) => id));
  const added = after.filter(({ id }) => !previous.has(id)).map(({ id }) => id);
  const updated = after.filter((item) => previous.has(item.id) && JSON.stringify(previous.get(item.id)) !== JSON.stringify(item)).map(({ id }) => id);
  const removed = before.filter(({ id }) => !next.has(id));
  return { added, updated, removed, total: added.length + updated.length + removed.length };
}

export function summarize(medicines) {
  const counts = Object.fromEntries(STATUSES.map((status) => [status, 0]));
  for (const { quantity } of medicines) counts[statusOf(quantity)]++;
  return counts;
}
