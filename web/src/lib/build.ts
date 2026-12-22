// Read at build time only. The files are put in place by scripts/copy-data.mjs.
import { readFileSync } from 'node:fs';
import countriesFile from '../../public/data/countries.json';
import indexFile from '../../public/data/index.json';
import lostFile from '../../public/data/lost.json';
import manifestFile from '../../public/data/manifest.json';
import steepnessFile from '../../public/data/steepness.json';
import type { Area } from './area';
import { parseIndex, type CountryNames, type IndexFile, type Resort } from './data';

export const manifest = manifestFile;
export const countries = countriesFile;
export const steepness = steepnessFile;
export const lost = lostFile;
export const resorts = parseIndex(indexFile as IndexFile);
export const byKey = new Map(
  resorts.filter((r): r is Resort & { key: string } => r.key !== null).map((r) => [r.key, r]),
);
export const countryNames: CountryNames = Object.fromEntries(
  Object.entries(countriesFile.countries).map(([code, c]) => [code, c.name]),
);

export function readArea(key: string): Area {
  return JSON.parse(readFileSync(`${process.cwd()}/public/data/areas/${key}.json`, 'utf-8')) as Area;
}
