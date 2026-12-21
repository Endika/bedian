import { readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { propIconSvg, propIconUrl } from '../../src/content/props';
import { PROP_CATALOG } from '../../src/domain/board/propCatalog';
import { parseDrawing } from '../../src/ui/maps/propDrawing';

const DIR = path.resolve(import.meta.dirname, '../../src/content/props');
const icons = PROP_CATALOG.map((prop) => prop.icon);

describe('the drawings of the props', () => {
  test('are one file for each prop of the catalogue and no file without a prop', () => {
    const files = readdirSync(DIR)
      .filter((name) => name.endsWith('.svg'))
      .sort();
    expect(files).toStrictEqual(icons.map((icon) => `${icon}.svg`).sort());
  });

  test.each(PROP_CATALOG)('$id is drawn with a view box of the shape of its footprint', (prop) => {
    const svg = propIconSvg(prop.icon) as string;
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="')).toBe(true);
    expect(svg).not.toMatch(/\bon\w+\s*=|href|<!|<\?|url\(|javascript:|<script/i);
    const drawing = parseDrawing(svg);
    expect(drawing.shapes.length).toBeGreaterThan(0);
    expect(drawing.width / drawing.height).toBeCloseTo(prop.width / prop.height, 5);
    for (const shape of drawing.shapes) expect(shape.d).toMatch(/^M[\d.-]/);
  });

  test('give their svg and an address to show it, and nothing for a drawing that is not there', () => {
    expect(propIconUrl('table')).toBe(
      `data:image/svg+xml,${encodeURIComponent(propIconSvg('table') as string)}`,
    );
    expect(propIconSvg('nothing')).toBeUndefined();
    expect(propIconUrl('nothing')).toBeUndefined();
  });
});
