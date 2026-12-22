import { readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { PEOPLE_PORTRAITS } from '../../../src/content/people/portraits';
import { isCoverPortrait } from '../../../src/domain/board/coverPortrait';
import { STOCK_PORTRAITS } from '../../../src/domain/character/defaultPortrait';

describe('the portraits of a disguise', () => {
  test('are the files there are, each one once', () => {
    const files = readdirSync('public/portraits').map((file) => file.replace('.webp', ''));
    const known = [...PEOPLE_PORTRAITS.map(({ id }) => id), ...STOCK_PORTRAITS];
    expect(known.sort()).toStrictEqual(files.sort());
  });

  test.each(['gente-nina', 'orco-nb-sagrado', 'creature:goblin-warrior'])('%s is one', (name) => {
    expect(isCoverPortrait(name)).toBe(true);
  });

  test.each(['nina', 'goblin-warrior', 'creature:gente-nina', 'creature:nobody', '', null, 3])(
    '%s is not',
    (name) => {
      expect(isCoverPortrait(name)).toBe(false);
    },
  );
});
