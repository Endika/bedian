import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SRD_FILES, sourceUrl } from './sources.mjs';

/* v8 ignore start */
// Stryker disable all
const cacheDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.cache/srd');
mkdirSync(cacheDir, { recursive: true });
for (const fileName of Object.values(SRD_FILES)) {
  const response = await fetch(sourceUrl(fileName));
  if (!response.ok) {
    console.error(`Could not download ${fileName}: HTTP ${response.status}`);
    process.exit(1);
  }
  writeFileSync(path.join(cacheDir, fileName), await response.text());
  console.log(`Downloaded ${fileName}`);
}
// Stryker restore all
/* v8 ignore stop */
