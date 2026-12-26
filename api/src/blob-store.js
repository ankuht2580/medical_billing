import { ContainerClient } from '@azure/storage-blob';

const json = { blobContentType: 'application/json; charset=utf-8', blobCacheControl: 'no-cache' };

async function readText(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

export function createBlobStore(containerSasUrl) {
  const container = new ContainerClient(containerSasUrl);
  const upload = (name, text, conditions) =>
    container.getBlockBlobClient(name).upload(text, Buffer.byteLength(text), { blobHTTPHeaders: json, conditions });
  return {
    async read(id) {
      try {
        const response = await container.getBlockBlobClient(`${id}.json`).download();
        return { text: await readText(response.readableStreamBody), etag: response.etag };
      } catch (error) {
        if (error?.statusCode === 404) return null;
        throw error;
      }
    },
    archive: (id, text, stamp) => upload(`history/${id}/${stamp}.json`, text, { ifNoneMatch: '*' }),
    write: (id, text, etag) => upload(`${id}.json`, text, { ifMatch: etag }),
  };
}
