import { describe, expect, test } from 'vitest';
import { toColumns } from '../../../src/application/character/characterDto';
import { srdCombatStats } from '../../../src/domain/mechanics/srd/combatStats';
import { srdDerivation } from '../../../src/domain/mechanics/srd/srdDerivation';
import type { MonsterAttack } from '../../../src/domain/rules/RuleProfile';
import { SHEET_COLUMNS } from '../../../src/infrastructure/supabase/characterSheet';
import {
  type CombatStatsOf,
  createServerFighters,
  type ServerFightersApi,
} from '../../../src/infrastructure/supabase/serverFighters';
import { full } from '../../application/ai/contextFixtures';
import { abilityScores, makeCharacter } from '../../domain/character/characterFixtures';
import { homebrew } from '../../domain/character/homebrewFixtures';
import { boardToken } from '../../server/board/boardFixtures';

const HERO = 'a1000000-0000-4000-8000-000000000001';
const BROKEN = 'a1000000-0000-4000-8000-000000000002';

const sheet = (id: string, data?: unknown) => {
  const columns = toColumns(makeCharacter({ id }));
  return {
    id,
    profile_id: 'srd-5.2',
    schema_version: columns.schemaVersion,
    data: data ?? columns.data,
    updated_at: '2026-12-13T00:00:00Z',
  };
};

const monster =
  full.monsters.find(({ attacksPerAction }) => attacksPerAction > 1) ?? full.monsters[0];

function setup({
  rows = [sheet(HERO), sheet(BROKEN, { name: 3 })],
  reply = null as { data: null; error: { code: string } | null } | null,
  loads = true,
  statsOf = ((id) => (id === 'srd-5.2' ? srdCombatStats : null)) as CombatStatsOf,
} = {}) {
  const asked: { ids: readonly string[]; profile: string }[] = [];
  const named: string[] = [];
  const api: ServerFightersApi = {
    from: (table) => ({
      select: (columns) => ({
        in: (column, ids) => ({
          eq: async (filter, profile) => {
            named.push(table, columns, column, filter);
            asked.push({ ids, profile });
            return reply ?? { data: rows.filter(({ id }) => ids.includes(id)), error: null };
          },
        }),
      }),
    }),
  };
  const fighters = createServerFighters(api, { load: async () => (loads ? full : null) }, statsOf);
  return { fighters, asked, named };
}

const at = (overrides: Parameters<typeof boardToken>[0]) => boardToken(overrides);

describe('the fighters of a board', () => {
  test('a character is what its sheet derives', async () => {
    const { fighters, asked, named } = setup();
    const token = at({ id: 't1', characterId: HERO });
    const derived = srdDerivation.derive(makeCharacter({ id: HERO }), full);
    const found = (await fighters.of('srd-5.2', [token])).get('t1');
    expect(found).toMatchObject({
      initiativeModifier: derived.initiative,
      attacksPerAction: derived.attacksPerAction,
      armorClass: derived.armorClass.value,
      temporaryHitPoints: makeCharacter({ id: HERO }).hitPoints.temporary,
    });
    expect(found).toMatchObject({
      creatureTypeId: 'humanoid',
      saveAdvantages: [],
      defences: { immunities: [], resistances: [], vulnerabilities: [] },
    });
    expect(found?.saveBonuses).toStrictEqual(
      Object.fromEntries(derived.savingThrows.map(({ abilityId, bonus }) => [abilityId, bonus])),
    );
    expect(found?.attacks).toStrictEqual(
      derived.weaponAttacks.map((weapon) => ({
        source: 'weapon',
        id: weapon.weaponId,
        name: weapon.name,
        bonus: weapon.bonus,
        reachFeet: weapon.reachFeet,
        normalFeet: weapon.normalFeet,
        longFeet: weapon.longFeet,
        damage: [{ dice: weapon.damage, damageTypeId: weapon.damageTypeId }],
      })),
    );
    expect(asked).toStrictEqual([{ ids: [HERO], profile: 'srd-5.2' }]);
    expect(named).toStrictEqual(['characters', SHEET_COLUMNS, 'id', 'profile_id']);
  });

  test('a character with what a plain creature lacks is told apart from one', async () => {
    const nimble = makeCharacter({
      id: HERO,
      baseAbilityScores: abilityScores(10, 18, 10, 10, 10, 10),
    });
    const { fighters } = setup({ rows: [sheet(HERO, toColumns(nimble).data)] });
    const found = await fighters.of('srd-5.2', [at({ id: 't1', characterId: HERO })]);
    expect(found.get('t1')?.initiativeModifier).toBe(4);
  });

  test('a homebrew weapon says whom its extra damage is for, but not what only a person can tell', async () => {
    const [bonus, dragons] = homebrew().effects;
    const burning = homebrew({
      effects: [
        bonus!,
        dragons!,
        { kind: 'damage', dice: '1d4', damageTypeId: 'fire', against: null },
        {
          kind: 'damage',
          dice: '1d8',
          damageTypeId: null,
          against: { kind: 'words', text: 'goblins' },
        },
        { kind: 'resistance', damageTypeId: 'cold' },
        { kind: 'advantage', on: { kind: 'save', abilityId: 'dex' } },
      ],
    });
    const { data } = toColumns(makeCharacter({ id: HERO, homebrew: [burning] }));
    const { fighters } = setup({ rows: [sheet(HERO, data)] });
    const found = (await fighters.of('srd-5.2', [at({ id: 't1', characterId: HERO })])).get('t1');
    expect(found?.attacks?.find(({ id }) => id === burning.id)?.damage).toStrictEqual([
      { dice: expect.stringContaining('1d6'), damageTypeId: 'slashing' },
      { dice: '1d6', damageTypeId: 'slashing', against: 'dragon' },
      { dice: '1d4', damageTypeId: 'fire' },
    ]);
    expect(found?.defences?.resistances).toStrictEqual(['cold']);
    expect(found?.saveAdvantages).toStrictEqual(['dex']);
  });

  test('a creature of the bestiary is what its stat block says', async () => {
    const { fighters, asked } = setup();
    const token = at({ id: 't2', side: 'foe', ownerId: null, monsterId: monster?.id ?? null });
    expect((await fighters.of('srd-5.2', [token])).get('t2')).toMatchObject({
      initiativeModifier: monster?.initiative.modifier,
      attacksPerAction: monster?.attacksPerAction,
      armorClass: monster?.armorClass,
      creatureTypeId: monster?.type,
    });
    expect(asked).toStrictEqual([]);
  });

  describe('the attacks and defences of a creature', () => {
    const attack: MonsterAttack = {
      range: 'both',
      bonus: 4,
      reachMetres: 1.5,
      normalMetres: 6,
      longMetres: 18,
      damage: [
        { dice: '1d6+2', damageTypeId: 'piercing' },
        { dice: '1', damageTypeId: 'fire' },
      ],
    };
    const entry = (name: string, withAttack: MonsterAttack | null) => ({
      name,
      description: '',
      attack: withAttack,
      save: null,
    });
    const beast = {
      ...(monster as NonNullable<typeof monster>),
      id: 'beast',
      armorClass: 14,
      actions: [entry('Mordisco', attack), entry('Rugido', null)],
      bonusActions: [
        entry('Salto', { ...attack, range: 'melee', normalMetres: null, longMetres: null }),
      ],
      reactions: [entry('Parada', { ...attack, reachMetres: null })],
      damageImmunities: [{ damageTypeId: 'poison' }, { note: 'de armas no mágicas' }],
      damageResistances: [{ damageTypeId: 'cold' }],
      damageVulnerabilities: [{ damageTypeId: 'fire' }, { damageTypeId: 'radiant' }],
    };
    const creature = async () => {
      const fighters = createServerFighters(
        {
          from: () => ({
            select: () => ({ in: () => ({ eq: async () => ({ data: [], error: null }) }) }),
          }),
        },
        { load: async () => ({ ...full, monsters: [beast] }) },
        () => srdCombatStats,
      );
      return (
        await fighters.of('srd-5.2', [
          at({ id: 'b', side: 'foe', ownerId: null, monsterId: 'beast' }),
        ])
      ).get('b');
    };

    test('has the actions, bonus actions and reactions that roll to hit, by name and in feet', async () => {
      expect((await creature())?.attacks).toStrictEqual([
        {
          source: 'entry',
          id: 'Mordisco',
          name: 'Mordisco',
          bonus: 4,
          reachFeet: 5,
          normalFeet: 20,
          longFeet: 60,
          damage: attack.damage,
        },
        {
          source: 'entry',
          id: 'Salto',
          name: 'Salto',
          bonus: 4,
          reachFeet: 5,
          normalFeet: null,
          longFeet: null,
          damage: attack.damage,
        },
        {
          source: 'entry',
          id: 'Parada',
          name: 'Parada',
          bonus: 4,
          reachFeet: null,
          normalFeet: 20,
          longFeet: 60,
          damage: attack.damage,
        },
      ]);
    });

    test('adds to a saving throw what its abilities say, and has the saves its entries ask for', async () => {
      const save = {
        abilityId: 'dex' as const,
        dc: 13,
        damage: [{ dice: '4d6', damageTypeId: 'fire' }],
        halfOnSuccess: true,
      };
      const fighters = createServerFighters(
        {
          from: () => ({
            select: () => ({ in: () => ({ eq: async () => ({ data: [], error: null }) }) }),
          }),
        },
        {
          load: async () => ({
            ...full,
            monsters: [
              {
                ...beast,
                abilities: [
                  { abilityId: 'dex', score: 14, modifier: 2, save: 5 },
                  { abilityId: 'str', score: 10, modifier: 0, save: 0 },
                ],
                actions: [entry('Aliento', null), { ...entry('Llamarada', null), save }],
              },
            ],
          }),
        },
        () => srdCombatStats,
      );
      const found = (
        await fighters.of('srd-5.2', [
          at({ id: 'b', side: 'foe', ownerId: null, monsterId: 'beast' }),
        ])
      ).get('b');
      expect(found?.saveBonuses).toStrictEqual({ dex: 5, str: 0 });
      expect(found?.saves).toStrictEqual([
        {
          id: 'Llamarada',
          name: 'Llamarada',
          abilityId: 'dex',
          dc: 13,
          damage: [{ dice: '4d6', damageTypeId: 'fire' }],
          halfOnSuccess: true,
        },
      ]);
    });

    test('has the damage types it is immune, resistant or vulnerable to, and not the notes', async () => {
      expect((await creature())?.defences).toStrictEqual({
        immunities: ['poison'],
        resistances: ['cold'],
        vulnerabilities: ['fire', 'radiant'],
      });
    });
  });

  test('any other token is plain: no modifier and one attack', async () => {
    const { fighters } = setup();
    const plain = { initiativeModifier: 0, attacksPerAction: 1 };
    const tokens = [
      at({ id: 'a', side: 'foe', ownerId: null }),
      at({ id: 'b', side: 'foe', ownerId: null, monsterId: 'not-in-the-bestiary' }),
    ];
    const result = await fighters.of('srd-5.2', tokens);
    expect([...result.entries()]).toStrictEqual([
      ['a', plain],
      ['b', plain],
    ]);
  });

  test('a character whose sheet is gone or cannot be read is plain', async () => {
    const { fighters } = setup();
    const tokens = [at({ id: 'a', characterId: BROKEN }), at({ id: 'b', characterId: 'nobody' })];
    const result = await fighters.of('srd-5.2', tokens);
    expect(result.get('a')).toStrictEqual({ initiativeModifier: 0, attacksPerAction: 1 });
    expect(result.get('b')).toStrictEqual({ initiativeModifier: 0, attacksPerAction: 1 });
  });

  test('are all plain for a profile this server cannot derive, and no sheet is read', async () => {
    const { fighters, asked } = setup({ statsOf: () => null });
    const result = await fighters.of('srd-5.2', [at({ id: 'a', characterId: HERO })]);
    expect(result.get('a')).toStrictEqual({ initiativeModifier: 0, attacksPerAction: 1 });
    expect(asked).toStrictEqual([]);
  });

  test('are all plain for a profile that is not loaded', async () => {
    const { fighters, asked } = setup({ loads: false });
    const tokens = [
      at({ id: 'a', characterId: HERO }),
      at({ id: 'b', monsterId: monster?.id ?? null }),
    ];
    const result = await fighters.of('srd-5.2', tokens);
    expect([...result.values()]).toStrictEqual(
      Array(2).fill({ initiativeModifier: 0, attacksPerAction: 1 }),
    );
    expect(asked).toStrictEqual([]);
  });

  test('fail when the sheets cannot be read, instead of rolling as if they were plain', async () => {
    for (const error of [{ code: 'x' }, null]) {
      const { fighters } = setup({ reply: { data: null, error } });
      await expect(fighters.of('srd-5.2', [at({ id: 'a', characterId: HERO })])).rejects.toThrow(
        'sheet lookup failed',
      );
    }
  });
});
