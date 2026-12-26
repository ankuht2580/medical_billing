import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Download, FileSpreadsheet, Minus, Plus, Search, Trash2, TriangleAlert } from 'lucide-react';
import { downloadStockWorkbook, MAX_FILE_MB, readStockFile } from './excel.js';
import { diffStock, fieldsFor, HOSPITAL, normalizeMedicines } from '../api/shared/stock.js';
import { Dialog, plural } from './ui.jsx';

export function describeChanges({ added, updated, removed }) {
  const parts = [[added.length, 'added'], [updated.length, 'updated'], [removed.length, 'removed']]
    .filter(([count]) => count).map(([count, label]) => `${count} ${label}`);
  return parts.length ? parts.join(', ') : 'No changes';
}

function ChangeSummary({ changes }) {
  return (
    <div className="change-summary">
      <span className="chip chip-added"><Plus size={14} /> {changes.added.length} added</span>
      <span className="chip chip-updated"><CheckCircle2 size={14} /> {changes.updated.length} updated</span>
      <span className="chip chip-removed"><Minus size={14} /> {changes.removed.length} removed</span>
      {changes.removed.length > 0 && <p className="removed-list">Will be removed: {changes.removed.slice(0, 5).map(({ brand, strength }) => `${brand} ${strength}`).join(', ')}{changes.removed.length > 5 ? `, and ${changes.removed.length - 5} more` : ''}.</p>}
    </div>
  );
}

let nextKey = 0;
const editable = (medicine = {}) => ({
  key: ++nextKey,
  id: medicine.id ?? '',
  brand: medicine.brand ?? '',
  generic: medicine.generic ?? '',
  strength: medicine.strength ?? '',
  manufacturer: medicine.manufacturer ?? '',
  pack: medicine.pack ?? '',
  quantity: medicine.quantity === undefined ? '' : String(medicine.quantity),
  ptr: typeof medicine.ptr === 'number' ? medicine.ptr.toFixed(2) : '',
  ptc: typeof medicine.ptc === 'number' ? medicine.ptc.toFixed(2) : '',
});

export function StockEditor({ pharmacy, close, save }) {
  const fields = fieldsFor(pharmacy.type).filter(({ key }) => key !== 'id');
  const [rows, setRows] = useState(() => pharmacy.medicines.map(editable));
  const [errors, setErrors] = useState([]);
  const [formError, setFormError] = useState('');
  const [query, setQuery] = useState('');
  const focusRow = useRef(null);
  const list = useRef(null);
  const needle = query.trim().toLowerCase();
  const visible = rows.filter((row) => `${row.brand} ${row.generic} ${row.manufacturer}`.toLowerCase().includes(needle)).length;

  useEffect(() => {
    if (focusRow.current === null) return;
    list.current?.querySelector(`[data-row="${focusRow.current}"] input`)?.focus();
    focusRow.current = null;
  }, [rows]);

  function update(index, key, value) {
    setRows((current) => current.map((row, position) => position === index ? { ...row, [key]: value } : row));
    setErrors((current) => current.filter(({ line }) => line !== index + 1));
  }
  function step(index, delta) {
    const quantity = rows[index].quantity.trim();
    update(index, 'quantity', String(Math.max(0, (/^\d+$/.test(quantity) ? Number(quantity) : 0) + delta)));
  }
  function add() {
    const row = editable();
    focusRow.current = row.key;
    setQuery('');
    setRows((current) => [...current, row]);
  }
  function remove(key) {
    setRows((current) => current.filter((row) => row.key !== key));
    setErrors([]);
    setFormError('');
  }
  function submit(event) {
    event.preventDefault();
    const result = normalizeMedicines(rows.map((values, index) => ({ line: index + 1, values })), pharmacy.type);
    setErrors(result.errors);
    if (result.errors.length) {
      setFormError(`Fix ${plural(result.errors.length, 'issue')} before saving.`);
      setQuery('');
      requestAnimationFrame(() => list.current?.querySelector('[aria-invalid="true"]')?.focus());
      return;
    }
    const failure = save(result.medicines);
    if (failure) setFormError(failure);
  }

  return (
    <Dialog title="Edit stock manually" close={close} wide>
      <p className="dialog-copy">Update quantities, correct details, add new medicines, or remove items that are no longer stocked. Changes stay in a draft until you export them.</p>
      <form onSubmit={submit} noValidate>
        <div className="editor-toolbar">
          <label className="search-wrap"><Search size={18} /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a medicine in this list" aria-label="Find a medicine in the editor" /></label>
          <button type="button" className="button" onClick={add}><Plus size={16} /> Add medicine</button>
        </div>
        {formError && <p className="warning" role="alert">{formError}</p>}
        {errors.filter(({ line }) => !line).map(({ message }) => <p className="warning" key={message}>{message}</p>)}
        <div className="editor-list" ref={list}>
          {rows.map((row, index) => {
            const rowErrors = errors.filter(({ line }) => line === index + 1);
            const shown = `${row.brand} ${row.generic} ${row.manufacturer}`.toLowerCase().includes(needle);
            const name = row.brand.trim() || 'new medicine';
            return (
              <fieldset key={row.key} data-row={row.key} className={`editor-row${rowErrors.length ? ' invalid' : ''}`} hidden={!shown}>
                <legend>Row {index + 1} <span>{row.brand.trim() || 'New medicine'}</span></legend>
                <div className="editor-grid">
                  {fields.map(({ key, title }) => {
                    const invalid = rowErrors.some(({ column }) => column === title);
                    if (key === 'quantity') {
                      return (
                        <label key={key} className="quantity-field"><span>{title}</span>
                          <span className="stepper">
                            <button type="button" onClick={() => step(index, -1)} aria-label={`Decrease quantity of ${name}`}><Minus size={15} /></button>
                            <input value={row.quantity} inputMode="numeric" onChange={(event) => update(index, key, event.target.value)} aria-invalid={invalid} />
                            <button type="button" onClick={() => step(index, 1)} aria-label={`Increase quantity of ${name}`}><Plus size={15} /></button>
                          </span>
                        </label>
                      );
                    }
                    return (
                      <label key={key}><span>{title}</span>
                        <input value={row[key]} inputMode={key === 'ptr' || key === 'ptc' ? 'decimal' : undefined} onChange={(event) => update(index, key, event.target.value)} aria-invalid={invalid} />
                      </label>
                    );
                  })}
                </div>
                {rowErrors.length > 0 && <ul className="row-errors">{rowErrors.map(({ message }) => <li key={message}>{message}</li>)}</ul>}
                <button type="button" className="text-button danger" onClick={() => remove(row.key)}><Trash2 size={15} /> Remove {name}</button>
              </fieldset>
            );
          })}
          {!visible && <p className="dialog-copy">No medicines match "{query}".</p>}
        </div>
        <div className="dialog-actions sticky-actions">
          <span className="editor-count">{plural(rows.length, 'medicine')}</span>
          <button type="button" className="button" onClick={close}>Cancel</button>
          <button className="button primary" type="submit">Save draft</button>
        </div>
      </form>
    </Dialog>
  );
}

export function ImportStock({ pharmacy, close, save }) {
  const [state, setState] = useState({ status: 'idle' });
  const [dragging, setDragging] = useState(false);
  const [templateError, setTemplateError] = useState('');
  const latest = useRef(0);
  const result = state.result;
  const changes = result && !result.errors.length ? diffStock(pharmacy.medicines, result.medicines) : null;

  async function handle(file) {
    if (!file) return;
    const attempt = ++latest.current;
    setState({ status: 'reading', fileName: file.name });
    try {
      const parsed = await readStockFile(file, pharmacy.type);
      if (attempt === latest.current) setState({ status: 'ready', fileName: file.name, result: parsed });
    } catch (error) {
      if (attempt === latest.current) setState({ status: 'error', fileName: file.name, error: error.message });
    }
  }
  async function template() {
    setTemplateError('');
    try {
      await downloadStockWorkbook(pharmacy);
    } catch (error) {
      console.error('Could not create workbook', error);
      setTemplateError('The Excel file could not be created. Try again.');
    }
  }
  function apply() {
    const failure = save(result.medicines);
    if (failure) setState({ ...state, status: 'error', error: failure });
  }

  return (
    <Dialog title="Import stock from Excel" close={close} wide>
      <ol className="import-steps">
        <li><strong>Download the current list.</strong> It already has the right columns{pharmacy.type === HOSPITAL ? ', including manufacturer, PTR, and PTC' : ''}.</li>
        <li><strong>Edit it in Excel.</strong> Change quantities, add rows, or delete rows. Leave <em>Medicine ID</em> blank for new medicines.</li>
        <li><strong>Upload the .xlsx file</strong> and review the changes before applying them to your draft.</li>
      </ol>
      <button type="button" className="button" onClick={template}><Download size={16} /> Download current stock (.xlsx)</button>
      {templateError && <p className="warning" role="alert">{templateError}</p>}
      <label className={`drop-zone${dragging ? ' dragging' : ''}`}
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => { event.preventDefault(); setDragging(false); handle(event.dataTransfer.files[0]); }}>
        <FileSpreadsheet size={32} />
        <strong>Drop an Excel file here, or browse</strong>
        <small>.xlsx only, up to {MAX_FILE_MB} MB. The first sheet is imported.</small>
        <input className="visually-hidden" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(event) => { handle(event.target.files[0]); event.target.value = ''; }} />
      </label>
      <div aria-live="polite">
        {state.status === 'reading' && <p className="save-notice">Reading {state.fileName}...</p>}
        {state.status === 'error' && <p className="warning" role="alert"><TriangleAlert size={16} /> {state.error}</p>}
        {result && <div className="import-result">
          <p className="file-name"><FileSpreadsheet size={16} /> {state.fileName} · {plural(result.rowCount, 'row')} read</p>
          {result.notices.map((notice) => <p key={notice} className="save-notice">{notice}</p>)}
          {result.errors.length > 0 ? <>
            <p className="warning" role="alert"><TriangleAlert size={16} /> {plural(result.errors.length, 'issue')} found. Fix them in Excel and upload the file again. Nothing has been imported.</p>
            <div className="table-scroll error-table" tabIndex={0} role="region" aria-label="Import issues">
              <table><thead><tr><th scope="col">Row</th><th scope="col">Column</th><th scope="col">Issue</th></tr></thead>
                <tbody>{result.errors.slice(0, 50).map((error, index) => <tr key={index}><td>{error.line ?? '-'}</td><td>{error.column ?? '-'}</td><td>{error.message}</td></tr>)}</tbody>
              </table>
            </div>
            {result.errors.length > 50 && <p className="dialog-copy">Showing the first 50 issues.</p>}
          </> : <>
            <p className="success-line"><CheckCircle2 size={17} /> {plural(result.medicines.length, 'medicine')} ready to import.</p>
            <ChangeSummary changes={changes} />
          </>}
        </div>}
      </div>
      <div className="dialog-actions">
        <button type="button" className="button" onClick={close}>Cancel</button>
        <button type="button" className="button primary" disabled={!changes} onClick={apply}>Apply to draft</button>
      </div>
    </Dialog>
  );
}
