import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { CREATURE_ICON_IDS } from '../../src/application/assets/creatureIcon';
import { ICON_LICENSE, type IconEntry, iconPageUrl, icons } from '../../src/content/icons';

const ROOT = path.resolve(import.meta.dirname, '../..');
const ICONS_DIR = path.join(ROOT, 'src/content/icons');
const entries = CREATURE_ICON_IDS.map((id) => [id, icons[id]] as const);

describe('the icon catalog', () => {
  test('has one entry for each creature icon id and nothing else', () => {
    expect(Object.keys(icons).sort()).toStrictEqual([...CREATURE_ICON_IDS].sort());
  });

  test('has a file for every entry and no file without an entry', () => {
    const files = readdirSync(ICONS_DIR)
      .filter((name) => name.endsWith('.svg'))
      .sort();
    expect(files).toStrictEqual(entries.map(([, entry]) => `${entry.name}.svg`).sort());
  });

  test.each(entries)('%s is a plain svg made of paths', (_id, entry) => {
    const svg = readFileSync(path.join(ICONS_DIR, `${entry.name}.svg`), 'utf-8');
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">')).toBe(
      true,
    );
    expect(svg.endsWith('</svg>')).toBe(true);
    const tags = new Set([...svg.matchAll(/<\/?([a-zA-Z][\w-]*)/g)].map((match) => match[1]));
    expect([...tags].sort()).toStrictEqual(['path', 'svg']);
    expect(svg).not.toMatch(/\bon\w+\s*=|href|<!|<\?|url\(|javascript:/i);
  });

  test.each(entries)(
    '%s has a label, an author from the repository and a url to serve it',
    (_id, entry) => {
      expect(entry.label.length).toBeGreaterThan(2);
      expect(['Lorc', 'Delapouite', 'sbed']).toContain(entry.author.name);
      expect(entry.author.url).toMatch(/^https:\/\//);
    },
  );

  test.each(entries)('%s serves the file named after it', (_id, entry) => {
    const svg = readFileSync(path.join(ICONS_DIR, `${entry.name}.svg`), 'utf-8');
    const drawing = svg.match(/<path fill="#fff" d="([^"]{40})/)?.[1] ?? '';
    expect(drawing).not.toBe('');
    expect(decodeURIComponent(entry.src)).toContain(drawing);
  });

  test('uses each icon once', () => {
    expect(new Set(entries.map(([, entry]) => entry.name)).size).toBe(entries.length);
    expect(new Set(entries.map(([, entry]) => entry.label)).size).toBe(entries.length);
  });

  test('links to the page of the icon on game-icons.net', () => {
    const entry: IconEntry = {
      label: 'x',
      name: 'dragon-head',
      author: { name: 'Lorc', url: 'https://example.org' },
      src: '',
    };
    expect(iconPageUrl(entry)).toBe('https://game-icons.net/1x1/lorc/dragon-head.html');
    expect(iconPageUrl(icons.generic)).toBe('https://game-icons.net/1x1/sbed/help.html');
  });

  test('is licensed CC BY 3.0', () => {
    expect(ICON_LICENSE).toStrictEqual({
      name: 'CC BY 3.0',
      url: 'https://creativecommons.org/licenses/by/3.0/',
    });
  });
});
