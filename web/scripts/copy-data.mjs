// Copy the pipeline's JSON files the site uses into public/data.
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../../data/derived/site/', import.meta.url));
const target = fileURLToPath(new URL('../public/data/', import.meta.url));
const items = [
  'index.json',
  'countries.json',
  'manifest.json',
  'steepness.json',
  'lost.json',
  'areas',
];

if (!items.every((item) => existsSync(source + item))) {
  console.error(`No data in ${source}. Run "uv run skia site" in pipeline/ first.`);
  process.exit(1);
}
rmSync(target, { recursive: true, force: true });
mkdirSync(target + 'areas', { recursive: true });
// File by file: a recursive cpSync fails on some shared folders.
const areas = readdirSync(source + 'areas').map((file) => `areas/${file}`);
for (const file of [...items.filter((item) => item !== 'areas'), ...areas]) {
  copyFileSync(source + file, target + file);
}
