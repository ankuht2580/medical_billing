import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Activity, ArrowUpRight, Building2, ChevronDown, CircleHelp, ClipboardList, Cloud, Cross,
  ExternalLink, FileSpreadsheet, LogIn, LogOut, ShieldCheck, Smartphone, UserRound,
} from 'lucide-react';
import { hasBlobSource, loadDirectory, loadPharmacy } from './blob-data.js';
import { getPublisher, signInUrl, signOutUrl } from './publish-api.js';
import { Register } from './register.jsx';
import { isDemoMobile, normalizeMobile } from '../api/shared/registry.js';
import { LOW_STOCK_MAX } from '../api/shared/stock.js';
import { Dialog } from './ui.jsx';
import './styles.css';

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

function Store({ id, owner, publisher }) {
  const resource = useResource(pharmacyLoader, id);
  const [fresh, setFresh] = useState(null);
  const published = fresh ?? resource.data;
  if (!published) return <ResourceState resource={resource} label="pharmacy stock" />;
  return <Register key={`${owner}:${id}`} published={published} owner={owner} publisher={publisher} onPublished={setFresh} />;
}

function OwnerLookup({ directory, publisher, onMatch }) {
  const [mobile, setMobile] = useState('');
  const [error, setError] = useState('');
  const publishable = publisher.pharmacyIds.filter((id) => directory.pharmacies.some((pharmacy) => pharmacy.id === id));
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
      {publisher.signedIn && publishable.length > 0 && <div className="signed-in-card">
        <p>Signed in with GitHub as <strong>{publisher.user}</strong>. You can publish stock for {publishable.length === 1 ? '1 store' : `${publishable.length} stores`}.</p>
        <button className="button primary" type="button" onClick={() => onMatch(publishable)}><ShieldCheck size={16} /> Open my stores</button>
      </div>}
      {publisher.available && !publisher.signedIn && <div className="signed-in-card">
        <p>Authorized pharmacy staff can sign in to publish stock updates directly.</p>
        <a className="button primary" href={signInUrl()}><LogIn size={16} /> Sign in with GitHub</a>
      </div>}
      <p>Or enter a demo mobile number to find its assigned stores. Demo numbers do not verify your identity and cannot publish.</p>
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
  const [publisher, setPublisher] = useState({ available: false, signedIn: false, pharmacyIds: [] });
  useEffect(() => {
    const controller = new AbortController();
    getPublisher(controller.signal).then(setPublisher, (error) => {
      if (error.name !== 'AbortError') console.warn('Could not check publishing access', error);
    });
    return () => controller.abort();
  }, []);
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
          {publisher.signedIn && <a className="about" href={signOutUrl()} title={`Signed in as ${publisher.user}`}><LogOut size={16} /> Sign out</a>}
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
            <p>{ownerView ? 'Update stock manually or from Excel, review every change, and publish the weekly update.' : 'Look up pharmacy credentials, check weekly medicine availability, and compare purchase and patient prices at hospital pharmacies.'}</p>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="art-ring ring-outer" /><div className="art-ring ring-inner" />
            <div className="art-tile"><Cross size={52} strokeWidth={1.35} /></div>
            <Activity className="art-pulse" size={74} strokeWidth={1.25} />
            <div className="art-spark">+</div>
          </div>
        </section>
        {!directory.data ? <ResourceState resource={directory} label="the directory" /> :
          ownerView && !owner ? <OwnerLookup directory={directory.data} publisher={publisher} onMatch={(ids) => { setAssigned(ids); setOwnerStore(ids[0]); }} /> :
          <>
            <section className="directory" aria-label="Pharmacy selection">
              <label className="picker">
                <span className="section-kicker">01 <i /> {owner ? 'ASSIGNED STORES' : 'SELECT A PHARMACY'}</span>
                <span className="select-wrap pharmacy-select"><Building2 size={19} />
                  <select value={unknown ? '' : selected} onChange={(event) => (owner ? setOwnerStore : setPublicStore)(event.target.value)}>
                    {unknown && <option value="" disabled>Choose a pharmacy</option>}
                    {choices.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                  </select><ChevronDown size={16} />
                </span>
              </label>
              <span className="demo-tag"><Cloud size={15} /> {hasBlobSource ? 'AZURE BLOB SOURCE' : 'BUNDLED SAMPLE DATA'}</span>
            </section>
            {unknown ? <p className="warning" role="alert">This pharmacy is not in the directory. Choose a store above.</p> : <Store key={`${owner}:${selected}`} id={selected} owner={owner} publisher={publisher} />}
          </>}
      </main>
      <footer className="site-footer"><div className="container footer-inner"><span><ShieldCheck size={18} /> MedRegister UP <i /> Public Pharmacy Directory</span><span>Demo only. Not an official FSDA website.</span></div></footer>
      {about && <Dialog title="About MedRegister UP" close={() => setAbout(false)}>
        <p className="dialog-copy">This is a demonstration of public pharmacy disclosures for Uttar Pradesh. It is not an official FSDA portal. Demo mobile numbers are not authentication; publishing requires an authorized GitHub sign-in.</p>
        <p className="dialog-copy"><ClipboardList size={18} /> Stock counts reflect the last published weekly update. This demo labels 1 to {LOW_STOCK_MAX} packs as low stock; verify actual availability with the pharmacy.</p>
        <p className="dialog-copy"><FileSpreadsheet size={18} /> Owners can update stock manually or import an Excel workbook. Drafts stay in their browser until an authorized account publishes them.</p>
        <p className="dialog-copy"><ExternalLink size={18} /> For QR access from another device, deploy the app to a public HTTPS URL. A local preview is not publicly reachable.</p>
      </Dialog>}
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
