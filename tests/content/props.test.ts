import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { iconPageUrl } from '../../src/content/icons';
import {
  PROP_ICON_AUTHORS,
  propIconEntries,
  propIconPath,
  propIconSvg,
} from '../../src/content/props';
import { PROP_CATALOG } from '../../src/domain/board/propCatalog';

const DIR = path.resolve(import.meta.dirname, '../../src/content/props');
const icons = PROP_CATALOG.map((prop) => prop.icon);

describe('the icons of the props', () => {
  test('are one file for each prop of the catalogue and no file without a prop', () => {
    const files = readdirSync(DIR)
      .filter((name) => name.endsWith('.svg'))
      .sort();
    expect(files).toStrictEqual(icons.map((icon) => `${icon}.svg`).sort());
  });

  test.each(icons)('%s is a plain svg made of paths, as the creature icons are', (icon) => {
    const svg = readFileSync(path.join(DIR, `${icon}.svg`), 'utf-8');
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">')).toBe(
      true,
    );
    expect(svg.endsWith('</svg>')).toBe(true);
    const tags = new Set([...svg.matchAll(/<\/?([a-zA-Z][\w-]*)/g)].map((match) => match[1]));
    expect([...tags].sort()).toStrictEqual(['path', 'svg']);
    expect(svg).not.toMatch(/\bon\w+\s*=|href|<!|<\?|url\(|javascript:/i);
    expect(propIconSvg(icon)).toBe(svg);
  });

  test('have an author each, one of the two the repository credits, and none for an icon without a prop', () => {
    expect(Object.keys(PROP_ICON_AUTHORS).sort()).toStrictEqual([...icons].sort());
    for (const icon of icons) {
      expect(['Lorc', 'Delapouite']).toContain(PROP_ICON_AUTHORS[icon]?.name);
      expect(PROP_ICON_AUTHORS[icon]?.url).toMatch(/^https:\/\//);
    }
  });

  test('give the outline of their drawing, and nothing for an icon that is not there', () => {
    for (const icon of icons) {
      const svg = readFileSync(path.join(DIR, `${icon}.svg`), 'utf-8');
      const outline = propIconPath(icon) ?? '';
      expect(outline).toMatch(/^M[\d.-]/);
      expect(svg).toContain(`<path fill="#fff" d="${outline}"/>`);
    }
    expect(propIconSvg('nothing')).toBeUndefined();
    expect(propIconPath('nothing')).toBeNull();
  });

  test('are listed for the credits in the order of the catalogue, each with the name of its prop', () => {
    const entries = propIconEntries();
    expect(entries.map((entry) => entry.name)).toStrictEqual(icons);
    expect(entries.map((entry) => entry.label)).toStrictEqual(
      PROP_CATALOG.map((prop) => prop.name),
    );
    const [first] = entries;
    expect(first?.author).toBe(PROP_ICON_AUTHORS.sarcophagus);
    expect(first?.src.startsWith('data:image/svg+xml,')).toBe(true);
    expect(decodeURIComponent(first?.src ?? '')).toContain(propIconSvg('sarcophagus'));
    expect(iconPageUrl(first as (typeof entries)[number])).toBe(
      'https://game-icons.net/1x1/delapouite/sarcophagus.html',
    );
  });
});
