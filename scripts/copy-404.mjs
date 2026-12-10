import { copyFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function copy404(distDir) {
  const source = path.join(distDir, 'index.html');
  if (!existsSync(source)) {
    throw new Error(`Cannot create 404.html: ${source} does not exist`);
  }
  copyFileSync(source, path.join(distDir, '404.html'));
}

/* v8 ignore start */
// Stryker disable all
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  copy404(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist'));
}
// Stryker restore all
/* v8 ignore stop */
