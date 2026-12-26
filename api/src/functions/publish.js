import { app } from '@azure/functions';
import { createBlobStore } from '../blob-store.js';
import { describePublisher, MAX_BODY_BYTES, publishStock, readPrincipal } from '../publish-core.js';

let store;
const json = (status, body) => ({ status, jsonBody: body, headers: { 'Cache-Control': 'no-store' } });

app.http('publisher', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'publisher',
  handler: async (request, context) => {
    try {
      const { status, body } = describePublisher({ principal: readPrincipal(request.headers.get('x-ms-client-principal')), env: process.env });
      return json(status, body);
    } catch (error) {
      context.error('Publisher lookup failed', error);
      return json(500, { error: 'Publishing is not configured correctly.' });
    }
  },
});

app.http('publishPharmacy', {
  methods: ['PUT'],
  authLevel: 'anonymous',
  route: 'pharmacies/{id}',
  handler: async (request, context) => {
    const principal = readPrincipal(request.headers.get('x-ms-client-principal'));
    if (!principal) return json(401, { error: 'Your sign-in has expired. Sign in again to publish.' });
    if (!process.env.PHARMACY_CONTAINER_SAS_URL) {
      context.error('PHARMACY_CONTAINER_SAS_URL is not set.');
      return json(500, { error: 'Publishing is not configured correctly.' });
    }
    const text = await request.text();
    if (Buffer.byteLength(text) > MAX_BODY_BYTES) return json(413, { error: 'The stock list is too large to publish.' });
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      return json(400, { error: 'The publish request is not valid JSON.' });
    }
    try {
      store ??= createBlobStore(process.env.PHARMACY_CONTAINER_SAS_URL);
      const id = request.params.id;
      const result = await publishStock({ principal, id, body, env: process.env, store });
      if (result.status === 200) context.log(`Published ${id} for ${principal.identityProvider}:${principal.userDetails}`);
      return json(result.status, result.body);
    } catch (error) {
      context.error('Publishing failed', error);
      return json(500, { error: 'Publishing failed. Nothing was changed. Try again.' });
    }
  },
});
