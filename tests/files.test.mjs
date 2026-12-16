// Offline mode only works for files listed in sw.js, so a forgotten one would break the app without a signal.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../', import.meta.url);
const listed = [...readFileSync(new URL('sw.js', root), 'utf8').match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
const walk = (dir) => readdirSync(new URL(`${dir}/`, root), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(`${dir}/${f.name}`) : `${dir}/${f.name}`));

test('every app file is saved for offline use, and every listed file exists', () => {
  const needed = ['./', 'index.html', 'manifest.json', ...['css', 'data', 'icons', 'js'].flatMap(walk)];
  assert.deepEqual([...listed].sort(), needed.sort());
});
