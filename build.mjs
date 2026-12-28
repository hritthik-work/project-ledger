import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const assetFiles = ['index.html', 'styles.css', 'login.html'];
const assets = Object.fromEntries(await Promise.all(
  assetFiles.map(async (name) => [name, await readFile(new URL(name, import.meta.url), 'utf8')]),
));
const browserOutput = new URL('dist/browser/', import.meta.url);
const { outputFiles } = await build({
  absWorkingDir: fileURLToPath(new URL('.', import.meta.url)),
  entryPoints: ['app.js', 'login.js'],
  outdir: fileURLToPath(browserOutput),
  bundle: true,
  splitting: true,
  format: 'esm',
  target: 'es2022',
  chunkNames: 'cloud',
  minify: true,
  write: false,
});
for (const file of outputFiles) {
  assets[file.path.split(/[\\/]/).at(-1)] = file.text;
}
const source = await readFile(new URL('worker.mjs', import.meta.url), 'utf8');
const output = new URL('dist/server/', import.meta.url);
await mkdir(output, { recursive: true });
await writeFile(new URL('index.js', output), `const assets = ${JSON.stringify(assets)};\n${source}`);
