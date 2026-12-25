import { describe, expect, test } from 'vitest';
import { renderCombat } from '../../../src/application/ai/renderCombat';
import type {
  BriefAttack,
  BriefCreature,
  BriefSave,
  BriefSlot,
  CombatBrief,
} from '../../../src/domain/combat/CombatBrief';

const slot = (overrides: Partial<BriefSlot> = {}): BriefSlot => ({
  position: 1,
  name: 'Aria',
  side: 'party',
  count: 1,
  current: false,
  ...overrides,
});

const claws: BriefAttack = {
  source: 'entry',
  id: 'Garras',
  name: 'Garras',
  bonus: 4,
  reachFeet: 5,
  normalFeet: null,
  longFeet: null,
  damage: [{ dice: '1d6+2', damageTypeId: 'slashing' }],
};

const creature = (overrides: Partial<BriefCreature> = {}): BriefCreature => ({
  tokenId: 'g1',
  name: 'Goblin',
  hitPoints: null,
  armorClass: null,
  conditions: [],
  resources: null,
  attacks: [],
  saves: [],
  sees: [],
  ...overrides,
});

const AS_OF_NOW =
  'Hit points are as of now: every blow the recent turns tell is off them already. Never apply it again, nor ask a player how many are left. Whoever has any left is on their feet and acts in their turn, even if they were told fallen.';

const brief = (overrides: Partial<CombatBrief> = {}): CombatBrief => ({
  round: 2,
  slots: [],
  creatures: [],
  ...overrides,
});

describe('the order of a combat', () => {
  test('says the round and marks the turn, each slot by its place', () => {
    expect(
      renderCombat(
        brief({
          slots: [slot(), slot({ position: 2, name: 'Goblin', side: 'foe', current: true })],
        }),
        'ft',
      ),
    ).toBe(
      `# Combat\nRound 2. Order, the turn now marked with >: 1 "Aria" (party); > 2 "Goblin" (foe)\n${AS_OF_NOW}`,
    );
  });

  test('writes a slot that is not seen as Desconocido, with no side, and how many of a group there are', () => {
    expect(
      renderCombat(
        brief({
          round: 1,
          slots: [
            slot({ name: null, side: null, count: 0 }),
            slot({ position: 2, name: 'Rata', side: 'foe', count: 3 }),
          ],
        }),
        'ft',
      ),
    ).toBe(
      `# Combat\nRound 1. Order, the turn now marked with >: 1 Desconocido; 2 "Rata" x3 (foe)\n${AS_OF_NOW}`,
    );
  });
});

describe('the creatures in turn', () => {
  test('say which damage is only against a type of creature', () => {
    const attack: BriefCreature['attacks'][number] = {
      source: 'weapon',
      id: 'w1',
      name: 'Colmillo',
      bonus: 4,
      reachFeet: 5,
      normalFeet: null,
      longFeet: null,
      damage: [
        { dice: '1d6+2', damageTypeId: 'slashing' },
        { dice: '1d6', damageTypeId: 'slashing', against: 'dragon' },
      ],
    };
    expect(renderCombat(brief({ creatures: [creature({ attacks: [attack] })] }), 'ft')).toContain(
      '1d6+2 slashing + 1d6 slashing only against dragon',
    );
  });

  const lines = (creatures: BriefCreature[], unit: 'ft' | 'm' = 'ft') =>
    renderCombat(brief({ creatures }), unit).split('\n').slice(2, -1);

  test('write what a creature has: hit points, armour class, conditions and sight', () => {
    expect(
      lines([
        creature({
          hitPoints: { current: 5, max: 7 },
          armorClass: 15,
          conditions: ['prone', 'poisoned'],
          sees: [
            { tokenId: 'a1', name: 'Aria', feet: 15 },
            { tokenId: 'b1', name: 'Bran', feet: 30 },
          ],
        }),
      ]),
    ).toStrictEqual([
      'In turn:',
      '- g1 "Goblin": HP 5/7; AC 15; conditions prone, poisoned; sees a1 "Aria" 15 ft, b1 "Bran" 30 ft',
    ]);
  });

  test('tell what is left of the turn, only what is free', () => {
    const resources = {
      movementFeet: 30,
      movementLeftFeet: 20,
      action: true,
      bonus: false,
      reaction: true,
      attacksLeft: 2,
    };
    expect(lines([creature({ resources })])[1]).toBe(
      '- g1 "Goblin": left move 20 ft of 30 ft, action, reaction, 2 attacks; sees no foe',
    );
    expect(
      lines([
        creature({
          resources: {
            ...resources,
            action: false,
            bonus: true,
            reaction: false,
            attacksLeft: 1,
          },
        }),
      ])[1],
    ).toBe('- g1 "Goblin": left move 20 ft of 30 ft, bonus action, 1 attack; sees no foe');
    expect(
      lines([
        creature({
          resources: { ...resources, bonus: false, reaction: false, attacksLeft: 0 },
        }),
      ])[1],
    ).toBe('- g1 "Goblin": left move 20 ft of 30 ft, action; sees no foe');
  });

  test('tell the features of the class that it may use, with the uses left', () => {
    const resources = {
      movementFeet: 30,
      movementLeftFeet: 0,
      action: true,
      bonus: true,
      reaction: false,
      attacksLeft: 0,
      features: [
        { id: 'second-wind', economy: 'bonus', uses: { left: 2, max: 3 } },
        { id: 'action-surge', economy: 'none', uses: { left: 0, max: 1 } },
        { id: 'bonus-dash', economy: 'bonus', uses: null },
      ],
    } as const;
    expect(lines([creature({ resources })])[1]).toBe(
      '- g1 "Goblin": left move 0 ft of 30 ft, action, bonus action; class second-wind x2, bonus-dash; sees no foe',
    );
  });

  test('tell what the Divine Spark rolls, even with no use left to list', () => {
    expect(lines([creature({ divineSpark: '1d8+2' })])[1]).toBe(
      '- g1 "Goblin": Divine Spark rolls 1d8+2; sees no foe',
    );
  });

  test('speak in the unit of the table', () => {
    const resources = {
      movementFeet: 30,
      movementLeftFeet: 20,
      action: false,
      bonus: false,
      reaction: false,
      attacksLeft: 0,
    };
    expect(
      lines(
        [
          creature({
            resources,
            sees: [{ tokenId: 'a1', name: 'Aria', feet: 15 }],
            attacks: [{ ...claws, reachFeet: 10, normalFeet: 80, longFeet: 320 }],
          }),
        ],
        'm',
      ),
    ).toStrictEqual([
      'In turn:',
      '- g1 "Goblin": left move 6 m of 9 m; sees a1 "Aria" 4.5 m',
      'Attacks (g1): entry "Garras" +4, reach 3 m, range 24 m/96 m, 1d6+2 slashing',
    ]);
  });

  test('write an attack by its entry or by its weapon, with a bonus that may be negative and every damage', () => {
    expect(
      lines([
        creature({
          attacks: [
            claws,
            {
              source: 'weapon',
              id: 'longbow',
              name: 'Arco largo',
              bonus: -1,
              reachFeet: null,
              normalFeet: 150,
              longFeet: 600,
              damage: [
                { dice: '1d8', damageTypeId: 'piercing' },
                { dice: '2', damageTypeId: 'fire' },
              ],
            },
          ],
        }),
      ])[2],
    ).toBe(
      'Attacks (g1): entry "Garras" +4, reach 5 ft, 1d6+2 slashing | weaponId longbow "Arco largo" -1, range 150 ft/600 ft, 1d8 piercing + 2 fire',
    );
  });

  test('write an attack with a bonus of zero as +0', () => {
    expect(lines([creature({ attacks: [{ ...claws, bonus: 0 }] })])[2]).toContain('"Garras" +0,');
  });

  test('write a range only when both of its distances are known', () => {
    const only = (normalFeet: number | null, longFeet: number | null) =>
      lines([creature({ attacks: [{ ...claws, reachFeet: null, normalFeet, longFeet }] })])[2];
    expect(only(80, null)).toBe('Attacks (g1): entry "Garras" +4, 1d6+2 slashing');
    expect(only(null, 320)).toBe('Attacks (g1): entry "Garras" +4, 1d6+2 slashing');
  });

  const breath: BriefSave = {
    name: 'Aliento',
    abilityId: 'dex',
    dc: 13,
    damage: [{ dice: '6d6', damageTypeId: 'fire' }],
    halfOnSuccess: true,
  };

  test('write the saves an effect asks for, with the damage and whether half is taken', () => {
    expect(lines([creature({ saves: [breath] })])[2]).toBe(
      'Saves they ask for (g1): entry "Aliento" DC 13 dex, 6d6 fire, half on a success',
    );
    expect(lines([creature({ saves: [{ ...breath, halfOnSuccess: false }] })])[2]).toBe(
      'Saves they ask for (g1): entry "Aliento" DC 13 dex, 6d6 fire',
    );
    expect(
      lines([
        creature({
          saves: [
            { ...breath, damage: [], halfOnSuccess: true },
            { ...breath, name: 'Mirada' },
          ],
        }),
      ])[2],
    ).toBe(
      'Saves they ask for (g1): entry "Aliento" DC 13 dex | entry "Mirada" DC 13 dex, 6d6 fire, half on a success',
    );
  });

  test('write what creatures share once, and what differs apart', () => {
    expect(
      lines([
        creature({ tokenId: 'g1', attacks: [claws] }),
        creature({ tokenId: 'g2', attacks: [claws] }),
        creature({ tokenId: 'g3', attacks: [{ ...claws, bonus: 5 }], saves: [breath] }),
      ]),
    ).toStrictEqual([
      'In turn:',
      '- g1 "Goblin": sees no foe',
      '- g2 "Goblin": sees no foe',
      '- g3 "Goblin": sees no foe',
      'Attacks (g1, g2): entry "Garras" +4, reach 5 ft, 1d6+2 slashing',
      'Attacks (g3): entry "Garras" +5, reach 5 ft, 1d6+2 slashing',
      'Saves they ask for (g3): entry "Aliento" DC 13 dex, 6d6 fire, half on a success',
    ]);
  });

  test('say "all" when all the creatures in turn share it, but name a lone creature', () => {
    expect(
      lines([
        creature({ tokenId: 'g1', attacks: [claws], saves: [breath] }),
        creature({ tokenId: 'g2', attacks: [claws], saves: [breath] }),
      ]).slice(-2),
    ).toStrictEqual([
      'Attacks (all): entry "Garras" +4, reach 5 ft, 1d6+2 slashing',
      'Saves they ask for (all): entry "Aliento" DC 13 dex, 6d6 fire, half on a success',
    ]);
    expect(lines([creature({ tokenId: 'g1', attacks: [claws] })]).slice(-1)).toStrictEqual([
      'Attacks (g1): entry "Garras" +4, reach 5 ft, 1d6+2 slashing',
    ]);
  });
});
