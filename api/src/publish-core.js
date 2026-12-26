import { createHash } from 'node:crypto';
import { isSlug, validatePharmacy } from '../shared/registry.js';
import { normalizeMedicines } from '../shared/stock.js';

export const MAX_BODY_BYTES = 512 * 1024;
const HASH = /^[a-f0-9]{64}$/;
const indiaDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
const reply = (status, body) => ({ status, body });

export function readPrincipal(header) {
  if (!header) return null;
  try {
    const principal = JSON.parse(Buffer.from(header, 'base64').toString('utf8'));
    return typeof principal?.identityProvider === 'string' && typeof principal?.userDetails === 'string' && principal.userDetails ? principal : null;
  } catch {
    return null;
  }
}

export const publisherKey = ({ identityProvider, userDetails }) => `${identityProvider}:${userDetails}`.toLowerCase();

// PHARMACY_PUBLISHERS is a JSON object such as {"github:octocat": ["pharmacy-id"]}.
export function readPublishers(raw) {
  const parsed = JSON.parse(raw || '{}');
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) ||
      !Object.values(parsed).every((ids) => Array.isArray(ids) && ids.every(isSlug))) {
    throw new Error('PHARMACY_PUBLISHERS must map "provider:user" keys to arrays of pharmacy IDs.');
  }
  return Object.fromEntries(Object.entries(parsed).map(([key, ids]) => [key.toLowerCase(), ids]));
}

export const contentHash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

export function describePublisher({ principal, env }) {
  if (!principal) return reply(401, { error: 'Sign in to publish.' });
  return reply(200, {
    user: principal.userDetails,
    provider: principal.identityProvider,
    pharmacyIds: readPublishers(env.PHARMACY_PUBLISHERS)[publisherKey(principal)] ?? [],
  });
}

export async function publishStock({ principal, id, body, env, store, now = new Date() }) {
  if (!principal) return reply(401, { error: 'Your sign-in has expired. Sign in again to publish.' });
  if (!isSlug(id)) return reply(400, { error: 'Unknown pharmacy.' });
  if (!(readPublishers(env.PHARMACY_PUBLISHERS)[publisherKey(principal)] ?? []).includes(id)) {
    return reply(403, { error: 'Your account is not allowed to publish stock for this pharmacy.' });
  }
  if (typeof body?.baseHash !== 'string' || !HASH.test(body.baseHash) || !Array.isArray(body.medicines)) {
    return reply(400, { error: 'The publish request is incomplete.' });
  }
  const current = await store.read(id);
  if (!current) return reply(404, { error: 'This pharmacy has no published file to update.' });
  let published;
  try {
    published = validatePharmacy(JSON.parse(current.text), id);
  } catch {
    return reply(500, { error: 'The currently published file is invalid. Fix it in Azure before publishing.' });
  }
  if (contentHash(published) !== body.baseHash) {
    return reply(409, { error: 'This pharmacy was updated after you loaded it. Reload, review the latest stock, and publish again.' });
  }
  const { medicines, errors } = normalizeMedicines(body.medicines.map((values, index) => ({ line: index + 1, values: values ?? {} })), published.type);
  if (errors.length) {
    return reply(400, { error: `The stock list has ${errors.length} problem${errors.length === 1 ? '' : 's'}.`, details: errors.slice(0, 20) });
  }
  const next = validatePharmacy({ ...published, updated: indiaDate.format(now), medicines }, id);
  await store.archive(id, current.text, `${published.updated}_${now.toISOString().replace(/[:.]/g, '-')}`);
  try {
    await store.write(id, `${JSON.stringify(next, null, 2)}\n`, current.etag);
  } catch (error) {
    if (error?.statusCode === 412) {
      return reply(409, { error: 'This pharmacy was updated while you were publishing. Reload and try again.' });
    }
    throw error;
  }
  return reply(200, { pharmacy: next });
}
