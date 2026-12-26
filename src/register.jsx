import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight, CalendarDays, CloudUpload, Copy, Download, Eye, FileBadge, FileSpreadsheet, LogIn,
  MapPin, Package, Pencil, Printer, QrCode, Search, Trash2, UserRound, Building2, ChevronDown,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { hasBlobSource } from './blob-data.js';
import { describeChanges, ImportStock, StockEditor } from './owner-tools.jsx';
import { publishStock, signInUrl } from './publish-api.js';
import { validatePharmacy, withMedicines } from '../api/shared/registry.js';
import { diffStock, HOSPITAL, STATUSES, statusOf, summarize } from '../api/shared/stock.js';
import { dateFormat, Dialog, downloadText, formatDate, istDate, plural, rupees } from './ui.jsx';

const storageKey = (id) => `medregister-draft-v3:${hasBlobSource ? 'blob' : 'sample'}:${id}`;
const collator = new Intl.Collator('en-IN', { sensitivity: 'base', numeric: true });
const byName = (a, b) => collator.compare(a.brand, b.brand) || collator.compare(a.strength, b.strength);
const SORTS = {
  listed: null,
  name: byName,
  'stock-desc': (a, b) => b.quantity - a.quantity || byName(a, b),
  'stock-asc': (a, b) => a.quantity - b.quantity || byName(a, b),
  'price-asc': (a, b) => a.ptc - b.ptc || byName(a, b),
};

function shareUrl(id) {
  const url = new URL(import.meta.env.VITE_PUBLIC_SITE_URL || window.location.href);
  url.search = '';
  url.searchParams.set('pharmacy', id);
  url.hash = '';
  return url.href;
}

function loadDraft(published, baseline) {
  try {
    const raw = localStorage.getItem(storageKey(published.id));
    if (raw === null) return {};
    const saved = JSON.parse(raw);
    if (saved?.baseline !== baseline) {
      return { stale: true, warning: 'The published stock changed after your draft was saved. Discard the old draft and start again from the current stock.' };
    }
    return { data: withMedicines(published, saved.medicines) };
  } catch (error) {
    console.warn('Could not load draft', error);
    return { stale: true, warning: 'Your saved draft could not be loaded. Discard it to start again.' };
  }
}

function InfoField({ icon: Icon, label, children }) {
  return (
    <div className="info-field">
      <div className="field-icon"><Icon size={17} /></div>
      <div><dt>{label}</dt><dd>{children}</dd></div>
    </div>
  );
}

const NO_PUBLISHER = { available: false, signedIn: false, pharmacyIds: [] };

export function Register({ published, owner, publisher = NO_PUBLISHER, onPublished }) {
  const baseline = JSON.stringify(published);
  const [draft, setDraft] = useState(() => owner ? loadDraft(published, baseline) : {});
  const [preview, setPreview] = useState(false);
  const [dialog, setDialog] = useState(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [sort, setSort] = useState('listed');
  const [notice, setNotice] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState('');
  const canPublish = publisher.signedIn && publisher.pharmacyIds.includes(published.id);
  const pharmacy = preview && draft.data ? draft.data : published;
  const hospital = pharmacy.type === HOSPITAL;
  const url = shareUrl(published.id);
  const nextDate = new Date(`${published.updated}T00:00:00Z`);
  nextDate.setUTCDate(nextDate.getUTCDate() + 7);
  const due = nextDate.toISOString().slice(0, 10) <= istDate.format(new Date());
  const changes = useMemo(() => draft.data ? diffStock(published.medicines, draft.data.medicines) : null, [draft.data, published]);
  const badges = preview && changes ? Object.fromEntries([...changes.added.map((id) => [id, 'New']), ...changes.updated.map((id) => [id, 'Updated'])]) : {};
  const counts = summarize(pharmacy.medicines);
  const needle = search.trim().toLowerCase();
  const medicines = pharmacy.medicines.filter((medicine) =>
    (!filter || statusOf(medicine.quantity) === filter) &&
    [medicine.brand, medicine.generic, medicine.strength, medicine.manufacturer].filter(Boolean).join(' ').toLowerCase().includes(needle));
  if (SORTS[sort]) medicines.sort(SORTS[sort]);

  function saveDraft(next) {
    let data;
    try {
      data = withMedicines(published, next);
    } catch (error) {
      return error.message;
    }
    const diff = diffStock(published.medicines, next);
    try {
      if (diff.total) localStorage.setItem(storageKey(published.id), JSON.stringify({ baseline, medicines: next }));
      else localStorage.removeItem(storageKey(published.id));
    } catch (error) {
      console.error('Could not save draft', error);
      return 'The draft could not be saved in this browser. Check that site storage is allowed.';
    }
    setDialog(null);
    setDraft(diff.total ? { data } : {});
    setPreview(Boolean(diff.total));
    setNotice(diff.total ? `Draft saved: ${describeChanges(diff)}. Public stock has not changed.` : 'This matches the published stock, so there is nothing to save.');
  }

  function clearDraft() {
    try {
      localStorage.removeItem(storageKey(published.id));
    } catch (error) {
      console.warn('Could not remove draft', error);
    }
    setDraft({});
    setPreview(false);
  }

  function discard() {
    clearDraft();
    setNotice('Draft discarded. Showing published stock.');
  }

  async function publish() {
    setPublishing(true);
    setPublishError('');
    try {
      const result = await publishStock(published, draft.data.medicines);
      if (result.ok && result.data?.pharmacy) {
        clearDraft();
        setDialog(null);
        onPublished(result.data.pharmacy);
        setNotice(`Published. Patients now see the stock dated ${formatDate(result.data.pharmacy.updated)}. The previous version was backed up in Azure.`);
        return;
      }
      const fallback = result.status === 401 ? 'Your sign-in has expired. Sign in again to publish.' : `Publishing failed (HTTP ${result.status}). Nothing was changed.`;
      const details = (result.data?.details ?? []).slice(0, 5).map(({ line, message }) => line ? `Row ${line}: ${message}` : message);
      setPublishError([result.data?.error ?? fallback, ...details].join(' '));
    } catch (error) {
      console.error('Could not publish', error);
      setPublishError('Publishing failed. Check your connection and try again. Nothing was changed.');
    } finally {
      setPublishing(false);
    }
  }

  function exportJson() {
    try {
      const payload = validatePharmacy({ ...draft.data, updated: istDate.format(new Date()) }, published.id);
      downloadText(`${published.id}.json`, `${JSON.stringify(payload, null, 2)}\n`, 'application/json');
      setNotice(`Exported ${published.id}.json, dated today. An authorized uploader must replace that file in Azure Blob Storage to publish it.`);
    } catch (error) {
      console.error('Could not export draft', error);
      setNotice('The draft could not be exported. Review it in the editor and try again.');
    }
  }

  function copyLink() {
    if (!navigator.clipboard) {
      setNotice('Copying is not available here. Use Open link instead.');
      return;
    }
    navigator.clipboard.writeText(url).then(
      () => setNotice('Pharmacy link copied.'),
      () => setNotice('The link could not be copied. Use Open link instead.'),
    );
  }

  return (
    <>
      <section className="profile card" aria-labelledby="pharmacy-title">
        <div className="profile-main">
          <div className="profile-title">
            <div className="profile-icon"><Building2 size={27} strokeWidth={1.8} /></div>
            <div><span className="pharmacy-type">{published.type} pharmacy</span><h2 id="pharmacy-title">{published.name}</h2></div>
          </div>
          <dl className="credentials">
            <InfoField icon={FileBadge} label="Drug license number"><strong>{published.license}</strong></InfoField>
            <InfoField icon={UserRound} label="Registered pharmacist"><strong>{published.pharmacist}</strong><small>{published.registration}</small></InfoField>
            <InfoField icon={MapPin} label="Licensed premises">{published.address}</InfoField>
          </dl>
        </div>
        <aside className="qr-panel">
          <div className="qr-image"><QRCodeSVG value={url} size={100} marginSize={4} fgColor="#111827" title={`QR code for ${published.name}`} /></div>
          <div className="qr-actions"><strong><QrCode size={15} /> Scan to open</strong><small>Pharmacy profile</small>
            <a href={url} target="_blank" rel="noreferrer">Open link <ArrowUpRight size={13} /></a>
            <button type="button" className="text-button" onClick={copyLink}><Copy size={13} /> Copy link</button>
            {owner && <button type="button" className="text-button" onClick={() => window.print()}><Printer size={13} /> Print QR poster</button>}
          </div>
        </aside>
      </section>

      {owner && <section className="card workspace" aria-labelledby="workspace-title">
        <div className="workspace-head">
          <div>
            <div className="section-kicker">WEEKLY UPDATE</div>
            <h2 id="workspace-title">{draft.data ? 'Draft ready for review' : 'Prepare this week\u2019s stock'}</h2>
            <p>{draft.data ? `${describeChanges(changes)} compared with the published list.` : 'Start from the published list. Patients keep seeing it until a new file is uploaded to Azure.'}</p>
          </div>
          <span className={`pill${due ? ' due' : ''}`}><CalendarDays size={15} /> {due ? 'Update due now' : `Due ${dateFormat.format(nextDate)}`}</span>
        </div>
        <ol className="steps">
          <li className={draft.data ? 'done' : 'current'}>
            <span className="step-no">1</span>
            <div><strong>Update stock</strong><small>Edit items one by one, or upload the full list from Excel.</small>
              <div className="step-actions">
                <button className="button" onClick={() => setDialog('edit')}><Pencil size={16} /> Edit manually</button>
                <button className="button" onClick={() => setDialog('import')}><FileSpreadsheet size={16} /> Import Excel</button>
              </div>
            </div>
          </li>
          <li className={draft.data ? 'current' : ''}>
            <span className="step-no">2</span>
            <div><strong>Review changes</strong><small>{draft.data ? 'Changed rows are labeled in the preview below.' : 'Save a draft to preview it.'}</small>
              <div className="step-actions">
                <button className="button" disabled={!draft.data} aria-pressed={preview} onClick={() => setPreview(!preview)}><Eye size={16} /> {preview ? 'Show published' : 'Preview draft'}</button>
              </div>
            </div>
          </li>
          <li>
            <span className="step-no">3</span>
            <div><strong>Publish</strong><small>{canPublish
              ? `Signed in as ${publisher.user}. Publishing updates the public page right away.`
              : publisher.signedIn
                ? `Signed in as ${publisher.user}, who is not authorized for this pharmacy. Export the JSON instead.`
                : publisher.available
                  ? 'Sign in with an authorized GitHub account to publish, or export the JSON.'
                  : 'Direct publishing works on the deployed site. Here, export the JSON instead.'}</small>
              <div className="step-actions">
                {canPublish && <button className="button primary" disabled={!draft.data} onClick={() => { setPublishError(''); setDialog('publish'); }}><CloudUpload size={16} /> Publish to Azure</button>}
                {publisher.available && !publisher.signedIn && <a className="button primary" href={signInUrl()}><LogIn size={16} /> Sign in to publish</a>}
                <button className={canPublish || (publisher.available && !publisher.signedIn) ? 'button' : 'button primary'} disabled={!draft.data} onClick={exportJson}><Download size={16} /> Export JSON</button>
                {(draft.data || draft.stale) && <button className="button" onClick={discard}><Trash2 size={16} /> Discard draft</button>}
              </div>
            </div>
          </li>
        </ol>
        {changes?.removed.length > 0 && <p className="removed-list">Removed in draft: {changes.removed.map(({ brand, strength }) => `${brand} ${strength}`).join(', ')}.</p>}
      </section>}

      <section className="stock" aria-labelledby="stock-title">
        <div className="stock-heading">
          <div>
            <div className="section-kicker">02 <i /> MEDICINE REGISTER</div>
            <h2 id="stock-title">{preview ? 'Draft preview' : 'Weekly medicine stock'}</h2>
            <div className="dates"><span><CalendarDays size={16} /> Last published <strong>{formatDate(published.updated)}</strong></span><span className={due ? 'due' : ''}>{due ? 'Update overdue since' : 'Next update due'} <strong>{dateFormat.format(nextDate)}</strong></span></div>
          </div>
        </div>
        {preview && <p className="warning">You are viewing an unpublished draft. Patients still see the published stock.</p>}
        {draft.warning && <p className="warning" role="alert">{draft.warning}</p>}
        {notice && <p className="save-notice" role="status">{notice}</p>}
        <div className="summary-grid" role="group" aria-label="Filter by stock status">
          <button className="summary-card" aria-pressed={!filter} onClick={() => setFilter('')}><span>All medicines</span><strong>{pharmacy.medicines.length}</strong></button>
          {STATUSES.map((status, index) => (
            <button key={status} className={`summary-card summary-${index}`} aria-pressed={filter === status} onClick={() => setFilter(filter === status ? '' : status)}>
              <span>{status}</span><strong>{counts[status]}</strong>
            </button>
          ))}
        </div>
        <div className="card stock-card">
          <div className="filters">
            <label className="search-wrap"><Search size={19} /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search medicines" placeholder={hospital ? 'Search brand, generic name or manufacturer...' : 'Search brand or generic name...'} /></label>
            <label className="select-wrap stock-filter">
              <select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort medicines">
                <option value="listed">Listed order</option>
                <option value="name">Name A–Z</option>
                <option value="stock-desc">Most stock first</option>
                <option value="stock-asc">Least stock first</option>
                {hospital && <option value="price-asc">Patient price: low to high</option>}
              </select>
              <ChevronDown size={16} />
            </label>
          </div>
          <div className="table-scroll" role="region" aria-label="Scrollable medicine stock table" tabIndex={0}>
            <table aria-label={`Medicine stock for ${pharmacy.name}`}>
              <thead><tr>
                <th scope="col">Medicine / brand</th><th scope="col">Generic name</th>
                {hospital && <th scope="col">Manufacturer</th>}
                <th scope="col">Availability</th>
                {hospital && <><th scope="col" className="price">PTR <small>Purchase</small></th><th scope="col" className="price">PTC <small>Patient</small></th></>}
              </tr></thead>
              <tbody>
                {medicines.map((medicine) => {
                  const status = statusOf(medicine.quantity);
                  return (
                    <tr key={medicine.id} className={badges[medicine.id] ? 'changed' : undefined}>
                      <th scope="row">{medicine.brand}{badges[medicine.id] && <span className="change-badge">{badges[medicine.id]}</span>}<small>{medicine.strength} / {medicine.pack}</small></th>
                      <td>{medicine.generic}</td>
                      {hospital && <td>{medicine.manufacturer}</td>}
                      <td><span className={`status status-${STATUSES.indexOf(status)}`}><i />{status}</span><small>{plural(medicine.quantity, 'pack')}</small></td>
                      {hospital && <><td className="price">{rupees.format(medicine.ptr)}</td><td className="price patient">{rupees.format(medicine.ptc)}</td></>}
                    </tr>
                  );
                })}
                {!medicines.length && <tr><td className="empty" colSpan={hospital ? 6 : 3}><Package size={25} /> No medicines match your filters. <button className="text-button" onClick={() => { setSearch(''); setFilter(''); }}>Clear filters</button></td></tr>}
              </tbody>
            </table>
          </div>
          <div className="table-note"><span role="status">Showing {medicines.length} of {plural(pharmacy.medicines.length, 'medicine')}</span>{hospital && <span>Prices in INR per listed pack</span>}</div>
        </div>
      </section>

      {owner && <div className="print-poster" aria-hidden="true">
        <p className="poster-kicker">MedRegister UP · Public pharmacy register</p>
        <h1>{published.name}</h1>
        <p>{published.type} pharmacy · License {published.license}</p>
        <QRCodeSVG value={url} size={280} marginSize={4} />
        <p className="poster-cta">Scan to check this pharmacy’s license details and weekly medicine stock{published.type === HOSPITAL ? ' and prices' : ''}.</p>
        <p>Registered pharmacist: {published.pharmacist} ({published.registration})</p>
        <p>{published.address}</p>
        <p className="poster-url">{url}</p>
      </div>}

      {dialog === 'edit' && <StockEditor pharmacy={draft.data ?? published} close={() => setDialog(null)} save={saveDraft} />}
      {dialog === 'import' && <ImportStock pharmacy={draft.data ?? published} close={() => setDialog(null)} save={saveDraft} />}
      {dialog === 'publish' && changes && <Dialog title="Publish stock update" close={() => setDialog(null)}>
        <p className="dialog-copy">Publish <strong>{describeChanges(changes)}</strong> for <strong>{published.name}</strong>? Patients will see this stock as soon as it is saved, dated {formatDate(istDate.format(new Date()))}.</p>
        <p className="dialog-copy">The current public file is backed up in Azure before it is replaced. If someone else published first, nothing is overwritten.</p>
        {publishError && <p className="warning" role="alert">{publishError}</p>}
        <div className="dialog-actions">
          <button type="button" className="button" disabled={publishing} onClick={() => setDialog(null)}>Cancel</button>
          <button type="button" className="button primary" disabled={publishing} onClick={publish}><CloudUpload size={16} /> {publishing ? 'Publishing...' : 'Publish now'}</button>
        </div>
      </Dialog>}
    </>
  );
}
