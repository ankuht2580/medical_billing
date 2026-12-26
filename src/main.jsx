import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Activity, ArrowUpRight, Building2, CalendarDays, ChevronDown, CircleHelp,
  ClipboardList, Cross, ExternalLink, FileBadge, MapPin, Package,
  Cloud, Download, Eye, LogOut, Pencil, QrCode, Search, ShieldCheck, Smartphone, UserRound, X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { hasBlobSource, loadDirectory, loadPharmacy } from './blob-data';
import { applyQuantities, isDemoMobile, normalizeMobile } from './registry';
import './styles.css';

const dateFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const istDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const available = ['In stock', 'Low stock', 'Out of stock'];
const statusOf = (quantity) => quantity === 0 ? available[2] : quantity <= 10 ? available[1] : available[0];
const formatDate = (date) => dateFormat.format(new Date(`${date}T00:00:00Z`));
const storageKey = (id) => `medregister-draft-v2:${hasBlobSource ? 'blob' : 'sample'}:${id}`;

function useResource(loader, id) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    loader(controller.signal, id).then(
      (data) => { if (!controller.signal.aborted) setResult({ id, attempt, data }); },
      (error) => {
        if (controller.signal.aborted) return;
        console.error('Could not load registry data', error);
        setResult({ id, attempt, error: 'Registry data could not be loaded. Check the Blob URL, access, CORS, and JSON format, then retry.' });
      },
    );
    return () => controller.abort();
  }, [loader, id, attempt]);
  return { ...(result?.id === id && result.attempt === attempt ? result : null), retry: () => setAttempt((value) => value + 1) };
}

const directoryLoader = (signal) => loadDirectory(signal);
const pharmacyLoader = (signal, id) => loadPharmacy(id, signal);

function ResourceState({ resource, label }) {
  return (
    <div className="card state-card" role={resource.error ? 'alert' : 'status'}>
      <p>{resource.error || `Loading ${label}...`}</p>
      {resource.error && <button className="button" onClick={resource.retry}>Retry</button>}
    </div>
  );
}

function shareUrl(id) {
  const url = new URL(import.meta.env.VITE_PUBLIC_SITE_URL || window.location.href);
  url.searchParams.set('pharmacy', id);
  url.hash = '';
  return url.href;
}

function Dialog({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  return (
    <dialog ref={ref} aria-labelledby="dialog-title" onClose={close}>
      <div className="dialog-heading">
        <h2 id="dialog-title">{title}</h2>
        <button className="icon-btn" onClick={() => ref.current.close()} aria-label="Close dialog"><X size={20} /></button>
      </div>
      {children}
    </dialog>
  );
}

function EditStock({ pharmacy, close, save }) {
  const [error, setError] = useState('');
  function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const quantities = Object.fromEntries(pharmacy.medicines.map(({ id }, index) => {
      const value = fields.get(`quantity-${index}`);
      return [id, typeof value === 'string' && value.trim() ? Number(value) : NaN];
    }));
    try {
      applyQuantities(pharmacy, quantities);
    } catch (error) {
      setError(error.message);
      return;
    }
    const failure = save(quantities);
    if (failure) setError(failure);
  }
  return (
    <Dialog title="Edit stock draft" close={close}>
      <p className="dialog-copy">Enter the available packs for {pharmacy.name}. Drafts are stored in this browser only and never change public stock.</p>
      <form onSubmit={submit}>
        <div className="stock-fields">
          {pharmacy.medicines.map((medicine, index) => (
            <label key={medicine.id}>
              <span><strong>{medicine.brand}</strong><small>{medicine.strength} / {medicine.pack}</small></span>
              <input name={`quantity-${index}`} type="number" min="0" step="1" required defaultValue={medicine.quantity} />
            </label>
          ))}
        </div>
        {error && <p className="warning" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="button" onClick={close}>Cancel</button>
          <button className="button primary" type="submit">Save draft</button>
        </div>
      </form>
    </Dialog>
  );
}

function InfoField({ icon: Icon, label, children }) {
  return (
    <div className="info-field">
      <div className="field-icon"><Icon size={17} /></div>
      <div><dt>{label}</dt><dd>{children}</dd></div>
    </div>
  );
}

function Store({ id, owner }) {
  const resource = useResource(pharmacyLoader, id);
  if (!resource.data) return <ResourceState resource={resource} label="pharmacy stock" />;
  return <Register key={`${owner}:${id}`} published={resource.data} owner={owner} />;
}

function Register({ published, owner }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [editing, setEditing] = useState(false);
  const [preview, setPreview] = useState(false);
  const [notice, setNotice] = useState('');
  const baseline = JSON.stringify(published);
  const [draft, setDraft] = useState(() => {
    if (!owner) return {};
    try {
      const raw = localStorage.getItem(storageKey(published.id));
      if (raw === null) return {};
      const saved = JSON.parse(raw);
      if (saved?.baseline !== baseline) return { warning: 'Published data has changed. Start a fresh draft from the current stock.' };
      return { data: applyQuantities(published, saved.quantities) };
    } catch (error) {
      console.warn('Could not load draft', error);
      return { warning: 'The saved draft could not be loaded. Showing published stock.' };
    }
  });
  const pharmacy = preview && draft.data ? draft.data : published;
  const hospital = pharmacy.type === 'Hospital-attached';
  const nextDate = new Date(`${pharmacy.updated}T00:00:00Z`);
  nextDate.setUTCDate(nextDate.getUTCDate() + 7);
  const due = nextDate.toISOString().slice(0, 10) <= istDate.format(new Date());
  const needle = search.trim().toLowerCase();
  const medicines = pharmacy.medicines.filter((medicine) =>
    (!filter || statusOf(medicine.quantity) === filter) &&
    [medicine.brand, medicine.generic, medicine.strength, medicine.manufacturer].filter(Boolean).join(' ').toLowerCase().includes(needle),
  );
  const url = shareUrl(pharmacy.id);

  function saveDraft(quantities) {
    try {
      localStorage.setItem(storageKey(published.id), JSON.stringify({ baseline, quantities }));
    } catch (error) {
      console.error('Could not save draft', error);
      return 'The draft could not be saved in this browser.';
    }
    setDraft({ data: applyQuantities(published, quantities) });
    setEditing(false);
    setPreview(true);
    setNotice('Draft saved in this browser. Public stock has not changed.');
  }

  function download() {
    const payload = { ...draft.data, updated: istDate.format(new Date()) };
    const url = URL.createObjectURL(new Blob([`${JSON.stringify(payload, null, 2)}\n`], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${published.id}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice('Export prepared. Review the file before an authorized uploader replaces the published blob.');
  }

  return (
    <>
        <section className="profile card" aria-labelledby="pharmacy-title">
          <div className="profile-main">
            <div className="profile-title">
              <div className="profile-icon"><Building2 size={27} strokeWidth={1.8} /></div>
              <div><span className="pharmacy-type">{pharmacy.type} pharmacy</span><h2 id="pharmacy-title">{pharmacy.name}</h2></div>
            </div>
            <dl className="credentials">
              <InfoField icon={FileBadge} label="Drug license number"><strong>{pharmacy.license}</strong></InfoField>
              <InfoField icon={UserRound} label="Registered pharmacist"><strong>{pharmacy.pharmacist}</strong><small>{pharmacy.registration}</small></InfoField>
              <InfoField icon={MapPin} label="Licensed premises">{pharmacy.address}</InfoField>
            </dl>
          </div>
          <aside className="qr-panel">
            <div className="qr-image"><QRCodeSVG value={url} size={100} marginSize={4} fgColor="#113b3d" title={`QR code for ${pharmacy.name}`} /></div>
            <div><strong><QrCode size={15} /> Scan to open</strong><small>Pharmacy profile</small>
              <a href={url} target="_blank" rel="noreferrer">Open link <ArrowUpRight size={13} /></a>
            </div>
          </aside>
        </section>

        <section className="stock" aria-labelledby="stock-title">
          <div className="stock-heading">
            <div>
              <div className="section-kicker">02 <i /> MEDICINE REGISTER</div>
              <h2 id="stock-title">Weekly medicine stock</h2>
              <div className="dates"><span><CalendarDays size={16} /> Last published <strong>{formatDate(published.updated)}</strong></span><span className={due ? 'due' : ''}>{due ? 'Update due' : 'Next update due'} <strong>{dateFormat.format(nextDate)}</strong></span></div>
            </div>
            {owner && <div className="stock-actions">
              <button className="button" onClick={() => setEditing(true)}><Pencil size={16} /> Edit stock draft</button>
              {draft.data && <button className="button" onClick={() => setPreview(!preview)} aria-pressed={preview}><Eye size={16} /> {preview ? 'View published' : 'Preview draft'}</button>}
              {preview && draft.data && <button className="button primary" onClick={download}><Download size={16} /> Export JSON</button>}
            </div>}
          </div>
          {preview && <p className="warning">Draft preview only. Export the JSON for an authorized Azure uploader; nothing here publishes directly.</p>}
          {draft.warning && <p className="warning" role="alert">{draft.warning}</p>}
          {notice && <p className="save-notice" role="status">{notice}</p>}
          <div className="card stock-card">
            <div className="filters">
              <label className="search-wrap"><Search size={19} /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search medicines" placeholder={hospital ? 'Search brand, generic name or manufacturer...' : 'Search brand or generic name...'} /></label>
              <label className="select-wrap stock-filter">
                <select value={filter} onChange={(event) => setFilter(event.target.value)} aria-label="Filter by stock status">
                  <option value="">All stock statuses</option>
                  {available.map((status) => <option key={status}>{status}</option>)}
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
                      <tr key={medicine.id}>
                        <th scope="row">{medicine.brand}<small>{medicine.strength} / {medicine.pack}</small></th>
                        <td>{medicine.generic}</td>
                        {hospital && <td>{medicine.manufacturer}</td>}
                        <td><span className={`status status-${available.indexOf(status)}`}><i />{status}</span><small>{medicine.quantity} {medicine.quantity === 1 ? 'pack' : 'packs'}</small></td>
                        {hospital && <><td className="price">{rupees.format(medicine.ptr)}</td><td className="price patient">{rupees.format(medicine.ptc)}</td></>}
                      </tr>
                    );
                  })}
                  {!medicines.length && <tr><td className="empty" colSpan={hospital ? 6 : 3}><Package size={25} /> No medicines match your filters. <button className="text-button" onClick={() => { setSearch(''); setFilter(''); }}>Clear filters</button></td></tr>}
                </tbody>
              </table>
            </div>
            <div className="table-note"><span role="status">{medicines.length} of {pharmacy.medicines.length} medicines</span>{hospital && <span>Prices in INR per listed pack</span>}</div>
          </div>
        </section>
      {editing && <EditStock pharmacy={draft.data ?? published} close={() => setEditing(false)} save={saveDraft} />}
    </>
  );
}

function OwnerLookup({ directory, onMatch }) {
  const [mobile, setMobile] = useState('');
  const [error, setError] = useState('');
  function lookup(event) {
    event.preventDefault();
    const normalized = normalizeMobile(mobile);
    if (!isDemoMobile(normalized)) return setError('Enter a 10-digit demo number starting with 0, not a real mobile number.');
    const match = directory.demoOwners.find((entry) => entry.mobile === normalized);
    if (!match) return setError('No demo stores are assigned to this number.');
    onMatch([...new Set(match.pharmacyIds)]);
  }
  return (
    <section className="card lookup" aria-labelledby="lookup-title">
      <div className="profile-icon"><Smartphone size={25} /></div>
      <h2 id="lookup-title">Owner lookup</h2>
      <p>Enter a demo mobile number to find its assigned stores. This does not verify your identity or grant Azure write access.</p>
      <form onSubmit={lookup}>
        <label htmlFor="demo-mobile">Demo mobile number</label>
        <div className="lookup-controls">
          <input id="demo-mobile" type="tel" value={mobile} onChange={(event) => { setMobile(event.target.value); setError(''); }} placeholder="0000000001" required />
          <button className="button primary" type="submit">Find my store <ArrowUpRight size={16} /></button>
        </div>
        {error && <p className="warning" role="alert">{error}</p>}
      </form>
      {directory.demoOwners.length > 0 && <p className="lookup-hint">Configured demo numbers: {directory.demoOwners.map(({ mobile }, index) =>
        <React.Fragment key={mobile}>{index > 0 && ', '}<strong>{mobile}</strong></React.Fragment>)}.</p>}
    </section>
  );
}

function App() {
  const directory = useResource(directoryLoader, 'directory');
  const [ownerView, setOwnerView] = useState(false);
  const [assigned, setAssigned] = useState([]);
  const [ownerStore, setOwnerStore] = useState('');
  const [publicStore, setPublicStore] = useState(() => new URLSearchParams(window.location.search).get('pharmacy') || '');
  const [about, setAbout] = useState(false);
  const owner = ownerView && assigned.length > 0;
  const entries = directory.data?.pharmacies ?? [];
  const choices = owner ? entries.filter(({ id }) => assigned.includes(id)) : entries;
  const requested = owner ? ownerStore : publicStore;
  const selected = requested || choices[0]?.id;
  const unknown = selected && !choices.some(({ id }) => id === selected);

  function exitOwner() {
    setOwnerView(false);
    setAssigned([]);
    setOwnerStore('');
  }

  return (
    <>
      <header className="site-header"><div className="container header-inner">
        <a className="brand" href="#directory" onClick={exitOwner} aria-label="MedRegister UP public directory">
          <span className="brand-mark"><Cross size={23} strokeWidth={2.5} /></span>
          <span><strong>MedRegister <em>UP</em></strong><small>PUBLIC PHARMACY DIRECTORY</small></span>
        </a>
        <nav className="header-actions" aria-label="Portal navigation">
          <button className="about" onClick={() => setAbout(true)}><CircleHelp size={17} /> About</button>
          {ownerView
            ? <button className="button" onClick={exitOwner}><LogOut size={16} /> Public directory</button>
            : <button className="button primary" onClick={() => setOwnerView(true)}><UserRound size={16} /> Owner lookup</button>}
        </nav>
      </div></header>
      <main className="container main" id="directory">
        <section className="hero" aria-labelledby="page-title">
          <div className="hero-copy">
            <div className="eyebrow"><span /> UTTAR PRADESH <b>/</b> {ownerView ? 'PHARMACY WORKSPACE' : 'PHARMACY TRANSPARENCY'}</div>
            <h1 id="page-title">{ownerView ? 'Owner workspace' : 'Public Pharmacy Register'}</h1>
            <p>{ownerView ? 'Find your demo store, prepare a weekly stock update, and preview what patients will see.' : 'Look up pharmacy credentials, check weekly medicine availability, and compare purchase and patient prices at hospital pharmacies.'}</p>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="art-ring ring-outer" /><div className="art-ring ring-inner" />
            <div className="art-tile"><Cross size={52} strokeWidth={1.35} /></div>
            <Activity className="art-pulse" size={74} strokeWidth={1.25} />
            <div className="art-spark">+</div>
          </div>
        </section>
        {!directory.data ? <ResourceState resource={directory} label="the directory" /> :
          ownerView && !owner ? <OwnerLookup directory={directory.data} onMatch={(ids) => { setAssigned(ids); setOwnerStore(ids[0]); }} /> :
          <>
            <section className="directory" aria-label="Pharmacy selection">
              <label className="picker">
                <span className="section-kicker">01 <i /> {owner ? 'ASSIGNED DEMO STORES' : 'SELECT A PHARMACY'}</span>
                <span className="select-wrap pharmacy-select"><Building2 size={19} />
                  <select value={unknown ? '' : selected} onChange={(event) => (owner ? setOwnerStore : setPublicStore)(event.target.value)}>
                    {unknown && <option value="" disabled>Choose a pharmacy</option>}
                    {choices.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                  </select><ChevronDown size={16} />
                </span>
              </label>
              <span className="demo-tag"><Cloud size={15} /> {hasBlobSource ? 'AZURE BLOB SOURCE' : 'BUNDLED SAMPLE DATA'}</span>
            </section>
            {unknown ? <p className="warning" role="alert">This pharmacy is not in the directory. Choose a store above.</p> : <Store key={`${owner}:${selected}`} id={selected} owner={owner} />}
          </>}
      </main>
      <footer className="site-footer"><div className="container footer-inner"><span><ShieldCheck size={18} /> MedRegister UP <i /> Public Pharmacy Directory</span><span>Demo only. Not an official FSDA website.</span></div></footer>
      {about && <Dialog title="About MedRegister UP" close={() => setAbout(false)}>
        <p className="dialog-copy">This is a demonstration of public pharmacy disclosures for Uttar Pradesh. It is not an official FSDA portal. Owner lookup uses fictional numbers and is not authentication.</p>
        <p className="dialog-copy"><ClipboardList size={18} /> Stock counts reflect the last listed weekly update. This demo labels 1 to 10 packs as low stock; verify actual availability with the pharmacy.</p>
        <p className="dialog-copy"><ExternalLink size={18} /> For QR access from another device, deploy the app to a public HTTPS URL. A local preview is not publicly reachable.</p>
      </Dialog>}
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
