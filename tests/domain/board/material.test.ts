import { expect, test } from 'vitest';
import { MATERIALS, RULE_OF_MATERIAL } from '../../../src/domain/board/GridMap';

test('there are fourteen materials, and each one brings a rule', () => {
  expect(MATERIALS).toHaveLength(15);
  expect(Object.keys(RULE_OF_MATERIAL).sort()).toStrictEqual([...MATERIALS].sort());
});

test('mud, ice, snow and shallow water are difficult, deep water is water and lava and chasms are impassable', () => {
  for (const material of ['mud', 'ice', 'snow', 'shallow'] as const) {
    expect(RULE_OF_MATERIAL[material]).toBe('difficult');
  }
  expect(RULE_OF_MATERIAL.deep).toBe('water');
  expect(RULE_OF_MATERIAL.lava).toBe('impassable');
  expect(RULE_OF_MATERIAL.chasm).toBe('impassable');
});

test('every other material is plain ground', () => {
  for (const material of [
    'stone',
    'cobble',
    'dirt',
    'grass',
    'sand',
    'wood',
    'carpet',
    'cave',
  ] as const) {
    expect(RULE_OF_MATERIAL[material]).toBe('normal');
  }
});
