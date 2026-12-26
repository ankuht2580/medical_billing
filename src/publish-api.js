const unavailable = { available: false, signedIn: false, pharmacyIds: [] };

export const signInUrl = () => `/.auth/login/github?post_login_redirect_uri=${encodeURIComponent(window.location.pathname + window.location.search)}`;
export const signOutUrl = () => `/.auth/logout?post_logout_redirect_uri=${encodeURIComponent(window.location.pathname + window.location.search)}`;

async function readJson(response) {
  return (response.headers.get('content-type') || '').includes('application/json') ? response.json() : null;
}

export async function getPublisher(signal) {
  if (!window.location.protocol.startsWith('http')) return unavailable;
  try {
    const response = await fetch('/api/publisher', { signal, credentials: 'same-origin', headers: { Accept: 'application/json' }, cache: 'no-store' });
    if (response.status === 401) return { available: true, signedIn: false, pharmacyIds: [] };
    const data = await readJson(response);
    if (!response.ok || !data || !Array.isArray(data.pharmacyIds)) return unavailable;
    return { available: true, signedIn: true, user: data.user, pharmacyIds: data.pharmacyIds };
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    return unavailable;
  }
}

export async function hashPharmacy(pharmacy) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(pharmacy)));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function publishStock(published, medicines) {
  const response = await fetch(`/api/pharmacies/${encodeURIComponent(published.id)}`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ baseHash: await hashPharmacy(published), medicines }),
  });
  const data = await readJson(response);
  return { ok: response.ok, status: response.status, data };
}
