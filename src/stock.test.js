import assert from 'node:assert/strict';
import test from 'node:test';
import { readSheet } from 'read-excel-file/universal';
import writeXlsxFile from 'write-excel-file/universal';
import { pharmacies } from './data.js';
import { diffStock, normalizeMedicines, parseStockSheet, stockToSheet } from '../api/shared/stock.js';

const [hospital, retail] = pharmacies;

test('an exported hospital workbook imports back unchanged after a quantity edit and a new row', async () => {
  const { data, columns } = stockToSheet(hospital);
  data[1][6] = { value: 3, type: Number };
  data.push(['', 'Coughless', 'Dextromethorphan', '10 mg/5 ml', 'Northfield Labs (demo)', '100 ml bottle', '15', '₹45.50', 62]);
  const sheet = await readSheet(await writeXlsxFile(data, { sheet: 'Stock', columns }).toArrayBuffer());
  const result = parseStockSheet(sheet, hospital.type);
  assert.deepEqual(result.errors, []);
  assert.equal(result.medicines.length, hospital.medicines.length + 1);
  assert.deepEqual(result.medicines.at(-1), {
    id: 'coughless-10-mg-5-ml', brand: 'Coughless', generic: 'Dextromethorphan', strength: '10 mg/5 ml',
    manufacturer: 'Northfield Labs (demo)', pack: '100 ml bottle', quantity: 15, ptr: 45.5, ptc: 62,
  });
  const changes = diffStock(hospital.medicines, result.medicines);
  assert.deepEqual([changes.added, changes.updated, changes.removed], [['coughless-10-mg-5-ml'], [hospital.medicines[0].id], []]);
});

test('row-level problems are reported with spreadsheet row numbers and nothing is imported', () => {
  const sheet = [
    ['Stock for this week'],
    ['Medicine ID', 'Brand', 'Generic name', 'Strength', 'Manufacturer', 'Pack', 'Quantity (packs)', 'PTR (INR)', 'PTC (INR)'],
    ['a1', 'Feverwell', 'Paracetamol', '500 mg', 'Demo Labs', 'Strip of 10', 5, 8.4, 12],
    ['a1', 'Feverwell', 'Paracetamol', '650 mg', 'Demo Labs', 'Strip of 10', -2, '8.405', 12],
    ['', '', 'Cetirizine', new Date('2026-05-10'), 'Demo Labs', 'Strip of 10', 'ten', 10, 15],
  ];
  const { medicines, errors } = parseStockSheet(sheet, hospital.type);
  assert.deepEqual(medicines, []);
  assert.deepEqual(errors.map(({ line, column }) => `${line}:${column}`), [
    '4:Medicine ID', '4:Quantity (packs)', '4:PTR (INR)', '5:Brand', '5:Strength', '5:Quantity (packs)',
  ]);
  assert.match(errors.find(({ column }) => column === 'Strength').message, /looks like a date/);
});

test('retail imports require only retail columns and drop hospital-only values', () => {
  const sheet = [
    ['Brand', 'Generic', 'Strength', 'Pack size', 'Qty', 'PTR', 'Notes'],
    ['Feverwell', 'Paracetamol', '500 mg', 'Strip of 10', '1,200', 9, 'front shelf'],
  ];
  const result = parseStockSheet(sheet, retail.type);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.medicines, [{ id: 'feverwell-500-mg', brand: 'Feverwell', generic: 'Paracetamol', strength: '500 mg', pack: 'Strip of 10', quantity: 1200 }]);
  assert.equal(result.notices.length, 2);
  assert.match(parseStockSheet([sheet[0].slice(0, 3), sheet[1]], retail.type).errors[0].message, /Missing columns: Pack, Quantity/);
});

test('generated IDs never collide with explicit IDs and empty lists are rejected', () => {
  const row = { brand: 'Feverwell', generic: 'Paracetamol', strength: '500 mg', pack: 'Strip', quantity: '1' };
  const { medicines } = normalizeMedicines([
    { line: 1, values: row },
    { line: 2, values: { ...row, id: 'feverwell-500-mg' } },
  ], retail.type);
  assert.deepEqual(medicines.map(({ id }) => id), ['feverwell-500-mg-2', 'feverwell-500-mg']);
  assert.match(normalizeMedicines([], retail.type).errors[0].message, /at least one/);
});
