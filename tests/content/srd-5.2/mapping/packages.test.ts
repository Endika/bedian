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
});
