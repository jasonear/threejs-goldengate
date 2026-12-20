import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(import.meta.url));

await mkdir(path.join(root, 'dist'), { recursive: true });

await build({
  entryPoints: [path.join(root, 'src/main.js')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['chrome100', 'safari15', 'firefox100'],
  outfile: path.join(root, 'dist/bundle.js'),
  legalComments: 'none',
  logLevel: 'info',
});

const [template, css] = await Promise.all([
  readFile(path.join(root, 'src/template.html'), 'utf8'),
  readFile(path.join(root, 'src/style.css'), 'utf8'),
]);
const js = await readFile(path.join(root, 'dist/bundle.js'), 'utf8');

const html = template.replace('/*__STYLE__*/', () => css).replace('/*__SCRIPT__*/', () => js);

await writeFile(path.join(root, 'dist/goldengate.html'), html, 'utf8');
await writeFile(path.join(root, 'golden-gate-bridge-threejs.html'), html, 'utf8');
await writeFile(path.join(root, '..', 'golden-gate-bridge-threejs.html'), html, 'utf8');

const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
console.log(`built dist/goldengate.html and golden-gate-bridge-threejs.html (${kb(Buffer.byteLength(html))})`);
console.log(`bundle ${kb(Buffer.byteLength(js))}`);
