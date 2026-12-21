import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { ILLUSTRATED_CREATURES } from '../../../src/content/creatures/images';
import { creatureStockName, hasIllustration } from '../../../src/domain/board/creaturePortrait';

describe('the illustrated creatures', () => {
  test('are exactly the files of public/creatures', () => {
    const files = readdirSync('public/creatures')
      .map((file) => file.replace(/\.webp$/, ''))
      .sort();
    expect([...ILLUSTRATED_CREATURES]).toStrictEqual(files);
  });

  test('are all SRD monsters', () => {
    const index = JSON.parse(readFileSync('src/content/srd-5.2/monster-index.json', 'utf-8')) as {
      id: string;
    }[];
    const known = new Set(index.map(({ id }) => id));
    expect(ILLUSTRATED_CREATURES.filter((id) => !known.has(id))).toStrictEqual([]);
    expect(ILLUSTRATED_CREATURES.every((id) => existsSync(`public/creatures/${id}.webp`))).toBe(
      true,
    );
  });

  test('are told apart from the rest by id, whatever Object has', () => {
    expect(hasIllustration('goblin-warrior')).toBe(true);
    expect(hasIllustration('aboleth')).toBe(false);
    expect(hasIllustration('constructor')).toBe(false);
    expect(hasIllustration(null)).toBe(false);
    expect(hasIllustration(undefined)).toBe(false);
  });

  test('stand as a stock portrait named after the monster', () => {
    expect(creatureStockName('owlbear')).toBe('creature:owlbear');
    expect(creatureStockName('aboleth')).toBeNull();
    expect(creatureStockName(null)).toBeNull();
  });
});
