import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { CREATURE_ICON_IDS } from '../../src/application/assets/creatureIcon';
import { ICON_LICENSE, iconPageUrl, icons } from '../../src/content/icons';

const ROOT = path.resolve(import.meta.dirname, '../..');
const entries = CREATURE_ICON_IDS.map((id) => icons[id]);

describe('NOTICE.md', () => {
  test('credits every icon with its page, its author and the licence', () => {
    const notice = readFileSync(path.join(ROOT, 'NOTICE.md'), 'utf-8');
    expect(notice).toContain(ICON_LICENSE.url);
    for (const entry of entries) {
      expect(notice).toContain(iconPageUrl(entry));
      expect(notice).toContain(entry.author.name);
      expect(notice).toContain(entry.author.url);
    }
  });
});
