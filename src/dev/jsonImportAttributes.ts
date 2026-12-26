import type { Plugin } from 'vite';

/** Built in pieces because the plugin also runs on this file under Vitest and would rewrite it. */
export function jsonImportEnd(): string {
  return [', { with:', "{ type: 'json' } })"].join(' ');
}

function stripJsonImportAttributes(code: string): string {
  return code.replaceAll(jsonImportEnd(), ')');
}

/** The dev server serves JSON as JS, so the browser refuses `{ type: 'json' }`. */
export function devJsonImports(): Plugin {
  return {
    name: 'dev-json-imports',
    apply: 'serve',
    enforce: 'pre',
    transform(code, id) {
      if (!/\.[cm]?tsx?$/.test(id.split('?')[0] as string)) return null;
      const stripped = stripJsonImportAttributes(code);
      return stripped === code ? null : { code: stripped, map: null };
    },
  };
}
