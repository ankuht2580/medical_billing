import { mkdir, writeFile } from 'node:fs/promises';
import { pharmacies, sampleDirectory } from '../src/data.js';

const output = new URL('../blob-demo/', import.meta.url);
await mkdir(output, { recursive: true });
for (const [name, data] of [['directory', sampleDirectory], ...pharmacies.map((item) => [item.id, item])]) {
  await writeFile(new URL(`${name}.json`, output), `${JSON.stringify(data, null, 2)}\n`);
}
console.log('Demo JSON files are ready in blob-demo.');
