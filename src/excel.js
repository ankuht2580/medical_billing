import { readSheet } from 'read-excel-file/browser';
import writeXlsxFile from 'write-excel-file/browser';
import { parseStockSheet, stockToSheet } from '../api/shared/stock.js';

export const MAX_FILE_MB = 5;

export async function readStockFile(file, type) {
  if (!/\.xlsx$/i.test(file.name)) throw new Error('Choose an Excel workbook saved as .xlsx.');
  if (file.size > MAX_FILE_MB * 1024 * 1024) throw new Error(`The file is larger than ${MAX_FILE_MB} MB.`);
  let sheet;
  try {
    sheet = await readSheet(file);
  } catch (error) {
    console.warn('Could not read workbook', error);
    throw new Error('This file could not be read. In Excel, save it as an .xlsx workbook and try again.');
  }
  return parseStockSheet(sheet, type);
}

export function downloadStockWorkbook(pharmacy) {
  const { data, columns } = stockToSheet(pharmacy);
  return writeXlsxFile(data, { sheet: 'Stock', columns, stickyRowsCount: 1 }).toFile(`${pharmacy.id}-stock.xlsx`);
}
