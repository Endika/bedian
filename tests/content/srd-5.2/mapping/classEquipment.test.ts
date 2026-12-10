import { describe, expect, it } from 'vitest';
import {
  assertFixesUsed,
  mapStartingEquipment,
} from '../../../../src/content/srd-5.2/mapping/classEquipment';
import type { RawClass, RawEquipmentOption } from '../../../../src/content/srd-5.2/mapping/raw';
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

const rawClass = (index: string, options: RawEquipmentOption[], blocks = 1): RawClass =>
  ({
    index,
    starting_equipment_options: Array.from({ length: blocks }, () => ({ from: { options } })),
  }) as unknown as RawClass;

const fixes = {
  'monk:a': [
    { itemId: 'spear', quantity: 1 },
    { chosenTool: true as const, quantity: 1 },
  ],
  'druid:a': [{ itemId: 'quarterstaff', quantity: 1, note: 'Druidic Focus' }],
  'wizard:a': [{ itemId: 'robe', quantity: 1, note: 'No translation' }],
};

describe('mapStartingEquipment', () => {
  it('names the packages a, b, c and keeps items and gold as the source has them', () => {
    const raw = rawClass('cleric', [
      { option_type: 'multiple', items: [item('mace'), item('shield', 2), gold(7)] },
      gold(110),
    ]);
    expect(mapStartingEquipment(raw, makeGlossary(), fixes)).toEqual([
      {
        id: 'a',
        items: [
          { itemId: 'mace', quantity: 1 },
          { itemId: 'shield', quantity: 2 },
        ],
        money: { currencyId: 'gp', amount: 7 },
      },
      { id: 'b', items: [], money: { currencyId: 'gp', amount: 110 } },
    ]);
  });

  it('replaces the items of a package with its fix and keeps its gold', () => {
    const raw = rawClass('monk', [
      { option_type: 'multiple', items: [item('nonsense'), gold(11)] },
      gold(50),
    ]);
    expect(mapStartingEquipment(raw, makeGlossary(), fixes)).toEqual([
      {
        id: 'a',
        items: [
          { itemId: 'spear', quantity: 1 },
          { chosenTool: true, quantity: 1 },
        ],
        money: { currencyId: 'gp', amount: 11 },
      },
      { id: 'b', items: [], money: { currencyId: 'gp', amount: 50 } },
    ]);
  });

  it('does not fix a package without an entry for its class and letter', () => {
    const raw = rawClass('monk', [
      { option_type: 'multiple', items: [item('x'), gold(2)] },
      { option_type: 'multiple', items: [item('y'), gold(3)] },
    ]);
    const [, b] = mapStartingEquipment(raw, makeGlossary(), fixes);
    expect(b?.items).toEqual([{ itemId: 'y', quantity: 1 }]);
  });

  it('translates the note of a fixed stack', () => {
    const raw = rawClass('druid', [{ option_type: 'multiple', items: [gold(9)] }]);
    expect(mapStartingEquipment(raw, makeGlossary(), fixes)[0]?.items).toStrictEqual([
      { itemId: 'quarterstaff', quantity: 1, note: 'canalizador druídico' },
    ]);
  });

  it('refuses a fix note without a translation', () => {
    expect(() =>
      mapStartingEquipment(rawClass('wizard', [gold(5)]), makeGlossary(), fixes),
    ).toThrow('itemNotes');
  });

  it.each([0, 2])('refuses %s starting equipment blocks', (blocks) => {
    expect(() =>
      mapStartingEquipment(rawClass('x', [gold(1)], blocks), makeGlossary(), fixes),
    ).toThrow('Class "x" must have exactly one starting equipment choice');
  });

  it('names the class when a package nests a group in a group', () => {
    const nested: RawEquipmentOption = {
      option_type: 'multiple',
      items: [{ option_type: 'multiple', items: [] }],
    };
    expect(() => mapStartingEquipment(rawClass('x', [nested]), makeGlossary(), fixes)).toThrow(
      'Class "x" equipment package "a" nests a group inside a group',
    );
  });
});

describe('assertFixesUsed', () => {
  const classes = ['monk', 'druid', 'wizard'].map((id) => rawClass(id, [gold(1), gold(2)]));

  it('accepts the fixes whose package the data has', () => {
    expect(() => assertFixesUsed(classes, fixes)).not.toThrow();
  });

  it('refuses a fix whose class the data lacks', () => {
    expect(() =>
      assertFixesUsed(
        classes.filter((raw) => raw.index !== 'monk'),
        fixes,
      ),
    ).toThrow('The equipment fix "monk:a" matches no starting equipment package');
  });

  it('refuses a fix whose package the data lacks', () => {
    const second = { 'monk:b': [], 'monk:c': [] };
    expect(() => assertFixesUsed(classes, { monk: [], 'monk:b': [] })).toThrow('"monk"');
    expect(() => assertFixesUsed(classes, second)).toThrow('"monk:c"');
    const empty = classes.map((raw) => (raw.index === 'monk' ? rawClass('monk', []) : raw));
    expect(() => assertFixesUsed(empty, fixes)).toThrow('"monk:a"');
    const noBlock = classes.map((raw) =>
      raw.index === 'monk' ? ({ ...raw, starting_equipment_options: [] } as RawClass) : raw,
    );
    expect(() => assertFixesUsed(noBlock, fixes)).toThrow('"monk:a"');
  });
});
