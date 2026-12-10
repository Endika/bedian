import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderCoreFiles } from '../../src/content/srd-5.2/mapping/build.ts';
import { assertClassTablesUsed } from '../../src/content/srd-5.2/mapping/classes.ts';
import { readSource } from './sources.mjs';

/* v8 ignore start */
// Stryker disable all
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const cacheDir = path.join(root, '.cache/srd');
const contentDir = path.join(root, 'src/content/srd-5.2');

const readJson = (file) => JSON.parse(readFileSync(file, 'utf-8'));
const glossary = readJson(path.join(contentDir, 'glossary.es.json'));
const source = readSource((fileName) => readJson(path.join(cacheDir, fileName)));

assertClassTablesUsed(source);
const files = renderCoreFiles(source, glossary);
mkdirSync(contentDir, { recursive: true });
for (const [fileName, text] of Object.entries(files)) {
  writeFileSync(path.join(contentDir, fileName), text);
  console.log(`Wrote ${fileName}`);
}
// Stryker restore all
/* v8 ignore stop */
