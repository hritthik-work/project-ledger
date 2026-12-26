import { mkdir, readFile, writeFile } from 'node:fs/promises';

const assetFiles = ['index.html', 'app.js', 'styles.css', 'login.html'];
const assets = Object.fromEntries(await Promise.all(
  assetFiles.map(async (name) => [name, await readFile(new URL(name, import.meta.url), 'utf8')]),
));
const source = await readFile(new URL('worker.mjs', import.meta.url), 'utf8');
const output = new URL('dist/server/', import.meta.url);
await mkdir(output, { recursive: true });
await writeFile(new URL('index.js', output), `const assets = ${JSON.stringify(assets)};\n${source}`);
