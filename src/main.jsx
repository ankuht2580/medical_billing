import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Activity, ArrowUpRight, Building2, CalendarDays, ChevronDown, CircleHelp,
  ClipboardList, Cross, ExternalLink, FileBadge, MapPin, Package,
  Pencil, QrCode, Search, ShieldCheck, UserRound, X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { pharmacies } from './data';
import './styles.css';

const dateFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const istDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const available = ['In stock', 'Low stock', 'Out of stock'];
const statusOf = (quantity) => quantity === 0 ? available[2] : quantity <= 10 ? available[1] : available[0];
const formatDate = (date) => dateFormat.format(new Date(`${date}T00:00:00Z`));
const storageKey = (id) => `medregister-weekly-v1:${id}`;

function getSnapshot(pharmacy) {
  try {
    const raw = localStorage.getItem(storageKey(pharmacy.id));
    if (raw === null) return { data: pharmacy };
    const saved = JSON.parse(raw);
    if (!saved || !/^\d{4}-\d{2}-\d{2}$/.test(saved.updated) ||
      Number.isNaN(Date.parse(saved.updated)) || !saved.quantities ||
      !pharmacy.medicines.every(({ id }) => Number.isSafeInteger(saved.quantities[id]) && saved.quantities[id] >= 0)) {
      return { data: pharmacy, warning: 'The saved update is invalid. Showing the original sample stock.' };
    }
    return {
      data: {
        ...pharmacy, updated: saved.updated,
        medicines: pharmacy.medicines.map((medicine) => ({ ...medicine, quantity: saved.quantities[medicine.id] })),
      },
    };
  } catch (error) {
    console.warn('Could not read demo stock update', error);
    return { data: pharmacy, warning: 'Saved updates could not be read. Showing the original sample stock.' };
  }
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
  function publish(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const quantities = Object.fromEntries(pharmacy.medicines.map(({ id }) => [id, Number(fields.get(id))]));
    if (Object.values(quantities).some((value) => !Number.isSafeInteger(value) || value < 0)) {
      setError('Enter a non-negative whole pack count for each medicine.');
      return;
    }
    try {
      localStorage.setItem(storageKey(pharmacy.id), JSON.stringify({ updated: istDate.format(new Date()), quantities }));
    } catch (error) {
      console.error('Could not save demo stock update', error);
      setError('The update could not be saved in this browser. Stock has not changed.');
      return;
    }
    save();
  }
  return (
    <Dialog title="Update weekly stock" close={close}>
      <p className="dialog-copy">Enter the available packs for {pharmacy.name}. Demo updates are stored in this browser only.</p>
      <form onSubmit={publish}>
        <div className="stock-fields">
          {pharmacy.medicines.map((medicine) => (
            <label key={medicine.id}>
              <span><strong>{medicine.brand}</strong><small>{medicine.strength} / {medicine.pack}</small></span>
              <input name={medicine.id} type="number" min="0" step="1" required defaultValue={medicine.quantity} />
            </label>
          ))}
        </div>
        {error && <p className="warning" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="button" onClick={close}>Cancel</button>
          <button className="button primary" type="submit">Save demo update</button>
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

function App() {
  const [selected, setSelected] = useState(() => {
    const linkId = new URLSearchParams(window.location.search).get('pharmacy');
    return pharmacies.find(({ id }) => id === linkId) ?? pharmacies[0];
  });
  const [snapshot, setSnapshot] = useState(() => getSnapshot(selected));
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [dialog, setDialog] = useState('');
  const [notice, setNotice] = useState('');
  const pharmacy = snapshot.data;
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

  function switchPharmacy(event) {
    const next = pharmacies.find(({ id }) => id === event.target.value);
    setSelected(next);
    setSnapshot(getSnapshot(next));
    setSearch('');
    setFilter('');
    setNotice('');
  }

  return (
    <>
      <header className="site-header">
        <div className="container header-inner">
          <a className="brand" href="#directory" aria-label="MedRegister UP home">
            <span className="brand-mark"><Cross size={23} strokeWidth={2.5} /></span>
            <span><strong>MedRegister <em>UP</em></strong><small>PUBLIC PHARMACY DIRECTORY</small></span>
          </a>
          <button className="about" onClick={() => setDialog('about')}><CircleHelp size={17} /> About this portal</button>
        </div>
      </header>
      <main className="container main" id="directory">
        <section className="hero" aria-labelledby="page-title">
          <div className="hero-copy">
            <div className="eyebrow"><span /> UTTAR PRADESH <b>/</b> PHARMACY TRANSPARENCY</div>
            <h1 id="page-title">Public Pharmacy Register</h1>
            <p>Look up pharmacy credentials, check weekly medicine availability, and compare purchase and patient prices at hospital pharmacies.</p>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="art-ring ring-outer" /><div className="art-ring ring-inner" />
            <div className="art-tile"><Cross size={52} strokeWidth={1.35} /></div>
            <Activity className="art-pulse" size={74} strokeWidth={1.25} />
            <div className="art-spark">+</div>
          </div>
        </section>

        <section className="directory" aria-label="Pharmacy selection">
          <label className="picker">
            <span className="section-kicker">01 <i /> SELECT A PHARMACY</span>
            <span className="select-wrap pharmacy-select"><Building2 size={19} />
              <select value={selected.id} onChange={switchPharmacy}>
                {pharmacies.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
              <ChevronDown size={16} />
            </span>
          </label>
          <span className="demo-tag"><span /> DEMONSTRATION DATA</span>
        </section>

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
              <div className="dates"><span><CalendarDays size={16} /> Last updated <strong>{formatDate(pharmacy.updated)}</strong></span><span className={due ? 'due' : ''}>{due ? 'Update due' : 'Next update due'} <strong>{dateFormat.format(nextDate)}</strong></span></div>
            </div>
            <button className="button" onClick={() => setDialog('edit')}><Pencil size={16} /> Update demo stock</button>
          </div>
          {snapshot.warning && <p className="warning" role="alert">{snapshot.warning}</p>}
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
            <div className="table-note"><span role="status">{medicines.length} of {pharmacy.medicines.length} medicines</span>{hospital && <span>Sample prices in INR per listed pack</span>}</div>
          </div>
        </section>
      </main>
      <footer className="site-footer"><div className="container footer-inner"><span><ShieldCheck size={18} /> MedRegister UP <i /> Public Pharmacy Directory</span><span>Demo only. Not an official FSDA website.</span></div></footer>
      {dialog === 'edit' && <EditStock pharmacy={pharmacy} close={() => setDialog('')} save={() => { setSnapshot(getSnapshot(selected)); setDialog(''); setNotice('Weekly stock saved in this browser.'); }} />}
      {dialog === 'about' && <Dialog title="About MedRegister UP" close={() => setDialog('')}>
        <p className="dialog-copy">This is a demonstration of the public disclosures described for retail and hospital-attached pharmacies in Uttar Pradesh. All pharmacy credentials, stock counts, and prices are sample data; this is not an official FSDA portal.</p>
        <p className="dialog-copy"><ClipboardList size={18} /> Stock counts reflect the last listed weekly update. This demo labels 1 to 10 packs as low stock; verify actual availability with the pharmacy.</p>
        <p className="dialog-copy"><ExternalLink size={18} /> For QR access from another device, deploy the app to a public HTTPS URL. A local preview is not publicly reachable.</p>
      </Dialog>}
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
