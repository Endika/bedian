import { describe, expect, it } from 'vitest';
import {
  mapPackage,
  mapPackages,
  packageId,
} from '../../../../src/content/srd-5.2/mapping/packages';
import type { RawEquipmentOption } from '../../../../src/content/srd-5.2/mapping/raw';
import { makeGlossary } from './glossaryFixture';

const item = (index: string, count = 1): RawEquipmentOption => ({
  option_type: 'counted_reference',
  count,
  of: { index },
});
const gold = (count: number): RawEquipmentOption => ({
  option_type: 'money',
  count,
  unit: 'gp',
});
const group = (...items: RawEquipmentOption[]): RawEquipmentOption => ({
  option_type: 'multiple',
  items,
});

describe('packageId', () => {
  it('names the alternatives a, b, c', () => {
    expect([0, 1, 2].map(packageId)).toEqual(['a', 'b', 'c']);
  });
});

describe('mapPackage', () => {
  const glossary = makeGlossary();

  it('maps the items and the money of a group', () => {
    expect(
      mapPackage(group(item('mace'), item('shield', 2), gold(7)), 'a', 'Class', glossary),
    ).toEqual({
      id: 'a',
      items: [
        { itemId: 'mace', quantity: 1 },
        { itemId: 'shield', quantity: 2 },
      ],
      money: { currencyId: 'gp', amount: 7 },
    });
  });

  it('maps a lone item and a lone sum of money', () => {
    expect(mapPackage(item('mace'), 'a', 'Class', glossary).items).toEqual([
      { itemId: 'mace', quantity: 1 },
    ]);
    expect(mapPackage(gold(50), 'b', 'Class', glossary)).toEqual({
      id: 'b',
      items: [],
      money: { currencyId: 'gp', amount: 50 },
    });
  });

  it('has no money when the source has none', () => {
    expect(mapPackage(group(item('mace')), 'a', 'Class', glossary).money).toBeNull();
  });

  it('uses the given items instead of the source and keeps the money', () => {
    const untranslatable: RawEquipmentOption = {
      option_type: 'counted_reference',
      count: 1,
      of: { index: 'book', note: 'No translation' },
    };
    const fix = [{ itemId: 'spear', quantity: 1 }];
    expect(mapPackage(group(untranslatable, gold(3)), 'a', 'Class', glossary, fix)).toEqual({
      id: 'a',
      items: fix,
      money: { currencyId: 'gp', amount: 3 },
    });
  });

  it('refuses a group inside a group, even with a fix', () => {
    expect(() => mapPackage(group(group(item('x'))), 'a', 'Class "x"', glossary, [])).toThrow(
      'Class "x" equipment package "a" nests a group inside a group',
    );
  });

  it('refuses two sums of money', () => {
    expect(() => mapPackage(group(gold(1), gold(2)), 'b', 'Class "x"', glossary)).toThrow(
      'Class "x" equipment package "b" has more than one sum of money',
    );
  });
});

describe('mapPackages', () => {
  const glossary = makeGlossary();
  const options = [group(item('mace'), gold(1)), gold(2), gold(3)];

  it('names the packages in order', () => {
    expect(mapPackages(options, 'Class', glossary).map(({ id }) => id)).toEqual(['a', 'b', 'c']);
  });

  it('applies the fix of each package', () => {
    const fix = [{ itemId: 'spear', quantity: 1 }];
    const packages = mapPackages(options, 'Class', glossary, (id) =>
      id === 'b' ? fix : undefined,
    );
    expect(packages.map(({ items }) => items)).toEqual([
      [{ itemId: 'mace', quantity: 1 }],
      fix,
      [],
    ]);
  });
});
