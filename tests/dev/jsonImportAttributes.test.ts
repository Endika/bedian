import { describe, expect, test } from 'vitest';
import { devJsonImports, stripJsonImportAttributes } from '../../src/dev/jsonImportAttributes';

type Transform = (code: string, id: string) => { code: string; map: null } | null;
const transform = devJsonImports().transform as Transform;
// Built in pieces: the plugin runs on this file under Vitest and would rewrite the literal calls.
const json = (spec: string, attributes = `{ with: { type: 'json' } }`) =>
  ['import(', spec, ', ', attributes, ')'].join('');

describe('stripJsonImportAttributes', () => {
  test('drops the json attribute of a dynamic import, with either quotes and any spacing', () => {
    expect(stripJsonImportAttributes(json(`'./a.json'`))).toBe(`import('./a.json')`);
    expect(
      stripJsonImportAttributes(['import( "./b.json" ,', '{with:{type:"json"}} )'].join('')),
    ).toBe(`import( "./b.json")`);
  });

  test('handles every import of the code', () => {
    const code = [`const a = ${json(`'./a.json'`)};`, `const b = ${json(`'./b.json'`)};`].join(
      '\n',
    );
    expect(stripJsonImportAttributes(code)).toBe(
      `const a = import('./a.json');\nconst b = import('./b.json');`,
    );
  });

  test('leaves other imports and mismatched quotes alone', () => {
    const untouched = [
      `import('./a.json')`,
      json(`'./a.ts'`),
      json(`'./a.json'`, `{ with: { type: 'css' } }`),
      json(`'./a.json"`),
      json(`'./a.json'`, `{ with: { type: 'json" } }`),
    ];
    for (const code of untouched) expect(stripJsonImportAttributes(code)).toBe(code);
  });
});

describe('devJsonImports', () => {
  test('runs on the dev server only and before the other plugins', () => {
    const plugin = devJsonImports();
    expect(plugin.apply).toBe('serve');
    expect(plugin.enforce).toBe('pre');
  });

  test('rewrites TypeScript modules, also with a query', () => {
    const code = json(`'./a.json'`);
    for (const id of ['/src/a.ts', '/src/a.tsx', '/src/a.mts', '/src/a.ts?v=1']) {
      expect(transform(code, id)).toEqual({ code: `import('./a.json')`, map: null });
    }
  });

  test('returns nothing for other files or when there is nothing to change', () => {
    expect(transform(json(`'./a.json'`), '/src/a.json')).toBeNull();
    expect(transform(json(`'./a.json'`), '/src/a.tsv')).toBeNull();
    expect(transform(`import('./a.json')`, '/src/a.ts')).toBeNull();
  });
});
