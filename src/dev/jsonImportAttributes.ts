import type { Plugin } from 'vite';

/**
 * How the formatter writes the end of a JSON import in `src/content`, the same everywhere. It is
 * built in pieces because the plugin also runs on this file under Vitest and would rewrite it.
 */
export function jsonImportEnd(): string {
  return [', { with:', "{ type: 'json' } })"].join(' ');
}

/** The code with `import('./x.json', { with: { type: 'json' } })` turned into `import('./x.json')`. */
export function stripJsonImportAttributes(code: string): string {
  return code.replaceAll(jsonImportEnd(), ')');
}

/**
 * The content modules import their JSON with `{ type: 'json' }` because Deno needs it on the server.
 * The dev server keeps the attribute but answers with JavaScript, which the browser refuses, so in
 * dev only the attribute is dropped; a build resolves the JSON itself and is left alone.
 */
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
