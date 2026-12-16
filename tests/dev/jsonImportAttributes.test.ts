import { describe, expect, test } from 'vitest';
import {
  devJsonImports,
  JSON_IMPORT_END,
  stripJsonImportAttributes,
} from '../../src/dev/jsonImportAttributes';

type Transform = (code: string, id: string) => { code: string; map: null } | null;
const transform = devJsonImports().transform as Transform;
// Built in pieces: the plugin runs on this file under Vitest and would rewrite the literal calls.
const json = (path: string, end = JSON_IMPORT_END) => `import('${path}'${end}`;

describe('stripJsonImportAttributes', () => {
  test('the end it drops is the one the formatter writes', () => {
    expect(JSON_IMPORT_END).toBe([', { with: {', "type: 'json'", '} })'].join(' '));
  });

  test('drops the json attribute of every import of the code', () => {
    const code = `const a = ${json('./a.json')};\nconst b = ${json('./b.json')};`;
    expect(stripJsonImportAttributes(code)).toBe(
      `const a = import('./a.json');\nconst b = import('./b.json');`,
    );
  });

  test('leaves other imports and other attributes alone', () => {
    const untouched = [
      `import('./a.json')`,
      json('./a.json', ", { with: { type: 'css' } })"),
      json('./a.json', ', { with: { type: "json" } })'),
    ];
    for (const code of untouched) expect(stripJsonImportAttributes(code)).toBe(code);
  });
});

describe('devJsonImports', () => {
  test('is named, runs on the dev server only and before the other plugins', () => {
    const plugin = devJsonImports();
    expect(plugin.name).toBe('dev-json-imports');
    expect(plugin.apply).toBe('serve');
    expect(plugin.enforce).toBe('pre');
  });

  test('rewrites TypeScript modules, also with a query', () => {
    for (const id of ['/src/a.ts', '/src/a.tsx', '/src/a.mts', '/src/a.ts?v=1']) {
      expect(transform(json('./a.json'), id)).toEqual({ code: `import('./a.json')`, map: null });
    }
  });

  test('returns nothing for other files or when there is nothing to change', () => {
    expect(transform(json('./a.json'), '/src/a.json')).toBeNull();
    expect(transform(json('./a.json'), '/src/a.tsv')).toBeNull();
    expect(transform(`import('./a.json')`, '/src/a.ts')).toBeNull();
  });
});
