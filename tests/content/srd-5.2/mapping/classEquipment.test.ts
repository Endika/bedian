import { describe, expect, it } from 'vitest';
import {
  assertFixesUsed,
  mapStartingEquipment,
  PACKAGE_FIXES,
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

describe('mapStartingEquipment', () => {
  it('names the packages a, b, c and keeps items and gold as the source has them', () => {
    const raw = rawClass('cleric', [
      { option_type: 'multiple', items: [item('mace'), item('shield', 2), gold(7)] },
      gold(110),
    ]);
    expect(mapStartingEquipment(raw, makeGlossary())).toEqual([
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

  it('replaces the items of a package with a fix and keeps its gold', () => {
    const raw = rawClass('monk', [
      { option_type: 'multiple', items: [item('nonsense'), gold(11)] },
      gold(50),
    ]);
    expect(mapStartingEquipment(raw, makeGlossary())).toEqual([
      {
        id: 'a',
        items: [
          { itemId: 'spear', quantity: 1 },
          { itemId: 'dagger', quantity: 5 },
          { chosenTool: true, quantity: 1 },
          { itemId: 'explorers-pack', quantity: 1 },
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
    const [, b] = mapStartingEquipment(raw, makeGlossary());
    expect(b?.items).toEqual([{ itemId: 'y', quantity: 1 }]);
  });

  it('translates the note of a fixed stack', () => {
    const raw = rawClass('druid', [{ option_type: 'multiple', items: [gold(9)] }]);
    const [a] = mapStartingEquipment(raw, makeGlossary());
    expect(a?.items).toContainEqual({
      itemId: 'quarterstaff',
      quantity: 1,
      note: 'canalizador druídico',
    });
  });

  it('names the subject of the warlock book', () => {
    const raw = rawClass('warlock', [{ option_type: 'multiple', items: [gold(15)] }]);
    expect(mapStartingEquipment(raw, makeGlossary())[0]?.items).toContainEqual({
      itemId: 'book',
      quantity: 1,
      note: 'de conocimiento oculto',
    });
  });

  it('refuses a fix note without a translation', () => {
    expect(() =>
      mapStartingEquipment(rawClass('wizard', [gold(5)]), { ...makeGlossary(), itemNotes: {} }),
    ).toThrow();
  });

  it.each([0, 2])('refuses %s starting equipment blocks', (blocks) => {
    expect(() => mapStartingEquipment(rawClass('x', [gold(1)], blocks), makeGlossary())).toThrow(
      'Class "x" must have exactly one starting equipment choice',
    );
  });

  it('names the class when a package nests a group in a group', () => {
    const nested: RawEquipmentOption = {
      option_type: 'multiple',
      items: [{ option_type: 'multiple', items: [] }],
    };
    expect(() => mapStartingEquipment(rawClass('x', [nested]), makeGlossary())).toThrow(
      'Class "x" equipment package "a" nests a group inside a group',
    );
  });
});

describe('PACKAGE_FIXES', () => {
  it('fixes five packages of the 5e-bits data against the Spanish SRD', () => {
    expect(Object.keys(PACKAGE_FIXES)).toEqual([
      'bard:a',
      'druid:a',
      'monk:a',
      'warlock:a',
      'wizard:a',
    ]);
  });
});

describe('assertFixesUsed', () => {
  const classes = ['bard', 'druid', 'monk', 'warlock', 'wizard'].map((id) =>
    rawClass(id, [gold(1), gold(2)]),
  );

  it('accepts the fixes whose package the data has', () => {
    expect(() => assertFixesUsed(classes)).not.toThrow();
  });

  it('refuses a fix whose class the data lacks', () => {
    expect(() => assertFixesUsed(classes.filter((raw) => raw.index !== 'monk'))).toThrow(
      'The equipment fix "monk:a" matches no starting equipment package',
    );
  });

  it('refuses a fix whose package the data lacks', () => {
    const empty = classes.map((raw) => (raw.index === 'bard' ? rawClass('bard', []) : raw));
    expect(() => assertFixesUsed(empty)).toThrow(
      'The equipment fix "bard:a" matches no starting equipment package',
    );
    const noBlock = classes.map((raw) =>
      raw.index === 'bard' ? ({ ...raw, starting_equipment_options: [] } as RawClass) : raw,
    );
    expect(() => assertFixesUsed(noBlock)).toThrow('"bard:a"');
  });
});
