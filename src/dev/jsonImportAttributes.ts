import type { Plugin } from 'vite';

const JSON_IMPORT_WITH_ATTRIBUTES =
  /(import\(\s*(['"])[^'"]+\.json\2)\s*,\s*\{\s*with:\s*\{\s*type:\s*(['"])json\3\s*\}\s*\}\s*\)/g;

/** The code with `import('./x.json', { with: { type: 'json' } })` turned into `import('./x.json')`. */
export function stripJsonImportAttributes(code: string): string {
  return code.replace(JSON_IMPORT_WITH_ATTRIBUTES, '$1)');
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
