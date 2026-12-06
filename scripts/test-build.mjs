import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { createHash } from 'node:crypto';

const root = resolve(import.meta.dirname, '..');
const dist = resolve(root, 'dist');
const files = directory => readdirSync(directory).flatMap(name => {
  const path = resolve(directory, name);
  return statSync(path).isDirectory() ? files(path) : [path];
});
const local = (url, from) => {
  const target = new URL(url, `https://zaifnatra.github.io/${relative(dist, from)}`);
  if (target.origin !== 'https://zaifnatra.github.io') return;
  const path = resolve(dist, '.' + decodeURIComponent(target.pathname));
  assert.ok(existsSync(path), `${relative(dist, from)} links to missing ${target.pathname}`);
  if (statSync(path).isDirectory()) assert.ok(existsSync(resolve(path, 'index.html')), `No index for ${target.pathname}`);
};
let checked = 0;
for (const file of files(dist)) {
  if (!/\.(html|css)$/.test(file)) continue;
  const source = readFileSync(file, 'utf8');
  const matches = file.endsWith('.html')
    ? source.matchAll(/(?:href|src)=["']([^"']+)["']/g)
    : source.matchAll(/url\(["']?([^"')]+)["']?\)/g);
  for (const [, url] of matches) {
    if (url.startsWith('#') || /^(data:|mailto:|tel:)/.test(url)) continue;
    local(url, file); checked++;
  }
}
for (const route of ['about', 'experience', 'projects', 'projects/mtl-minted', 'outside', 'resume']) {
  assert.ok(existsSync(resolve(dist, route, 'index.html')), `Missing ${route} route`);
}
// Static asset paths assembled in the JS scene must survive the reorganization too.
for (const group of ['images', 'fonts', 'textures', 'wasm', 'icons', 'styles', 'scripts']) {
  for (const file of files(resolve(root, 'public/assets', group))) {
    const deployed = resolve(dist, 'assets', group, relative(resolve(root, 'public/assets', group), file));
    assert.deepEqual(readFileSync(deployed), readFileSync(file), `Asset mismatch: ${file}`);
  }
}
const wasm = readFileSync(resolve(dist, 'assets/wasm/trail_core.wasm'));
const hash = createHash('sha256').update(wasm).digest('hex').slice(0, 16);
const bundle = files(resolve(dist, 'assets')).filter(file => file.endsWith('.js')).map(file => readFileSync(file, 'utf8')).join('\n');
assert.ok(bundle.includes(`assets/wasm/trail_core.wasm?v=${hash}`), 'Movement URL is not versioned with the deployed binary');
for (const name of ['cv.pdf', 'Huzaifa_Fareed_Resume.pdf']) {
  const pdf = readFileSync(resolve(dist, name));
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  assert.deepEqual(pdf, readFileSync(resolve(root, 'public/Huzaifa_Fareed_Resume.pdf')));
}
assert.ok(readFileSync(resolve(dist, 'README.md'), 'utf8').includes('Tech stack'));
assert.ok(!existsSync(resolve(dist, 'archive')), 'Archive leaked into the published build');
console.log(`Build checks passed: ${checked} links, all routes, assets, PDF aliases and versioned WebAssembly.`);
