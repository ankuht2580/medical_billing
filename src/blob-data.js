import { pharmacies, sampleDirectory } from './data.js';
import { validateDirectory, validatePharmacy } from '../api/shared/registry.js';

const container = import.meta.env.VITE_BLOB_CONTAINER_URL?.trim();
export const hasBlobSource = Boolean(container);

async function fetchBlob(file, signal) {
  const base = new URL(container);
  if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash) {
    throw new Error('Use a public HTTPS Blob container URL without credentials, query parameters, or fragments.');
  }
  const url = new URL(file, `${base.href.replace(/\/+$/, '')}/`);
  const response = await fetch(url, { signal, cache: 'no-cache', credentials: 'omit' });
  if (!response.ok) throw new Error(`${file} returned HTTP ${response.status}.`);
  return response.json();
}

export async function loadDirectory(signal) {
  return validateDirectory(container ? await fetchBlob('directory.json', signal) : sampleDirectory);
}

export async function loadPharmacy(id, signal) {
  return validatePharmacy(container ? await fetchBlob(`${encodeURIComponent(id)}.json`, signal) :
    pharmacies.find((pharmacy) => pharmacy.id === id), id);
}
