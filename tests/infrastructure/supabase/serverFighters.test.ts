import { describe, expect, test } from 'vitest';
import { toColumns } from '../../../src/application/character/characterDto';
import type { HomebrewItem } from '../../../src/domain/character/Homebrew';
import { homebrewContent } from '../../../src/domain/mechanics/homebrewAtTable';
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
import {
  abilityScores,
  classLevels,
  makeCharacter,
  worn,
} from '../../domain/character/characterFixtures';
import { homebrew } from '../../domain/character/homebrewFixtures';
import { boardToken } from '../../server/board/boardFixtures';
import { homebrewApi } from './homebrewApi';

const HERO = 'a1000000-0000-4000-8000-000000000001';
const BROKEN = 'a1000000-0000-4000-8000-000000000002';

const CAMPAIGN = 'c1000000-0000-4000-8000-000000000001';
const TABLE = { campaignId: CAMPAIGN, profileId: 'srd-5.2' };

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

const accepting = (item: HomebrewItem) => ({
  rulings: [
    {
      character_id: HERO,
      item_id: item.id,
      content: homebrewContent(item),
      verdict: 'accepted' as const,
    },
  ],
});

function setup({
  rows = [sheet(HERO), sheet(BROKEN, { name: 3 })],
  reply = null as { data: null; error: { code: string } | null } | null,
  loads = true,
  statsOf = ((id) => (id === 'srd-5.2' ? srdCombatStats : null)) as CombatStatsOf,
  wearReply = { data: [], error: null } as { data: object[] | null; error: object | null },
  homebrewSetup = {} as Parameters<typeof homebrewApi>[0],
} = {}) {
  const asked: { ids: readonly string[]; profile: string }[] = [];
  const named: string[] = [];
  const table = homebrewApi(homebrewSetup);
  const sheets = {
    from: (name: string) => ({
      select: (columns: string) => ({
        in: (column: string, ids: readonly string[]) => ({
          eq: async (filter: string, profile: string) => {
            named.push(name, columns, column, filter);
            asked.push({ ids, profile });
            return reply ?? { data: rows.filter(({ id }) => ids.includes(id)), error: null };
          },
        }),
      }),
    }),
  };
  const worn: (readonly string[])[] = [];
  const wear = {
    select: (columns: string) => ({
      in: async (column: string, ids: readonly string[]) => {
        expect([columns, column]).toStrictEqual(['character_id, spent_features', 'character_id']);
        worn.push(ids);
        return wearReply;
      },
    }),
  };
  const api = {
    from: (name: string) =>
      name === 'character_wear'
        ? wear
        : name === 'characters'
          ? sheets.from(name)
          : table.api.from(name as 'campaigns'),
  } as unknown as ServerFightersApi;
  const fighters = createServerFighters(api, { load: async () => (loads ? full : null) }, statsOf);
  return { fighters, asked, named, worn, decided: table.asked };
}

const at = (overrides: Parameters<typeof boardToken>[0]) => boardToken(overrides);

describe('the fighters of a board', () => {
  test('a character is what its sheet derives', async () => {
    const { fighters, asked, named } = setup();
    const token = at({ id: 't1', characterId: HERO });
    const derived = srdDerivation.derive(makeCharacter({ id: HERO }), full);
    const found = (await fighters.of(TABLE, [token])).get('t1');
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
        byStrength: weapon.byStrength,
        sneaky: weapon.sneaky,
        damage: [{ dice: weapon.damage, damageTypeId: weapon.damageTypeId }],
      })),
    );
    expect(asked).toStrictEqual([{ ids: [HERO], profile: 'srd-5.2' }]);
    expect(named).toStrictEqual(['characters', SHEET_COLUMNS, 'id', 'profile_id']);
  });

  test('a character has the defences and the luck of its species', async () => {
    const { data } = toColumns(makeCharacter({ id: HERO, speciesId: 'halfling' }));
    const { fighters } = setup({ rows: [sheet(HERO, data)] });
    const found = (await fighters.of(TABLE, [at({ id: 't1', characterId: HERO })])).get('t1');
    expect(found).toMatchObject({ conditionSaveAdvantages: ['frightened'], rerollsOnes: true });
  });

  test('an orc endures until it has spent it', async () => {
    const enduring = async (spent_features: Record<string, number>, speciesId = 'orc') => {
      const { data } = toColumns(makeCharacter({ id: HERO, speciesId }));
      const { fighters } = setup({
        rows: [sheet(HERO, data)],
        wearReply: { data: [{ character_id: HERO, spent_features }], error: null },
      });
      return (await fighters.of(TABLE, [at({ id: 't1', characterId: HERO })])).get('t1')?.endures;
    };
    expect(await enduring({ 'adrenaline-rush': 1 })).toBe(true);
    expect(await enduring({ 'relentless-endurance': 1 })).toBe(false);
    expect(await enduring({}, 'dwarf')).toBe(false);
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
    const { fighters } = setup({ rows: [sheet(HERO, data)], homebrewSetup: accepting(burning) });
    const found = (await fighters.of(TABLE, [at({ id: 't1', characterId: HERO })])).get('t1');
    expect(found?.attacks?.find(({ id }) => id === burning.id)?.damage).toStrictEqual([
      { dice: expect.stringContaining('1d6'), damageTypeId: 'slashing' },
      { dice: '1d6', damageTypeId: 'slashing', against: 'dragon' },
      { dice: '1d4', damageTypeId: 'fire' },
    ]);
    expect(found?.defences?.resistances).toStrictEqual(['cold']);
    expect(found?.saveAdvantages).toStrictEqual(['dex']);
  });

  test('a homebrew item counts as the table decided, which is asked only for who has any', async () => {
    const strong = homebrew({ effects: [{ kind: 'attack', bonus: 3 }] });
    const rows = [
      sheet(HERO, toColumns(makeCharacter({ id: HERO, homebrew: [strong] })).data),
      sheet(BROKEN, toColumns(makeCharacter({ id: BROKEN })).data),
    ];
    const tokens = [at({ id: 't1', characterId: HERO }), at({ id: 't2', characterId: BROKEN })];
    const bonusWith = async (homebrewSetup: Parameters<typeof homebrewApi>[0]) => {
      const { fighters, decided } = setup({ rows, homebrewSetup });
      const found = (await fighters.of(TABLE, tokens)).get('t1');
      expect(decided[0]).toContainEqual([HERO]);
      expect(decided[0]).toContain(CAMPAIGN);
      return found?.attacks?.find(({ id }) => id === strong.id)?.bonus as number;
    };
    const waiting = await bonusWith({});
    const accepted = await bonusWith(accepting(strong));
    expect(accepted - waiting).toBe(3);

    const tables: unknown[] = [];
    const nobody = setup({
      rows: rows.slice(1),
      statsOf: () => (character, profile, table) => {
        tables.push(table);
        return srdCombatStats(character, profile, table);
      },
    });
    await nobody.fighters.of(TABLE, tokens);
    expect(nobody.decided).toStrictEqual([]);
    expect(tables).toStrictEqual([{ campaignId: CAMPAIGN, humanGm: false, rulings: [] }]);
  });

  test('a creature of the bestiary is what its stat block says', async () => {
    const { fighters, asked } = setup();
    const token = at({ id: 't2', side: 'foe', ownerId: null, monsterId: monster?.id ?? null });
    expect((await fighters.of(TABLE, [token])).get('t2')).toMatchObject({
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
        homebrewApi().api as ServerFightersApi,
        { load: async () => ({ ...full, monsters: [beast] }) },
        () => srdCombatStats,
      );
      return (
        await fighters.of(TABLE, [at({ id: 'b', side: 'foe', ownerId: null, monsterId: 'beast' })])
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
        homebrewApi().api as ServerFightersApi,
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
        await fighters.of(TABLE, [at({ id: 'b', side: 'foe', ownerId: null, monsterId: 'beast' })])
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

  test('a character whose sheet is gone or cannot be read is plain', async () => {
    const { fighters } = setup();
    const tokens = [at({ id: 'a', characterId: BROKEN }), at({ id: 'b', characterId: 'nobody' })];
    const result = await fighters.of(TABLE, tokens);
    expect(result.get('a')).toStrictEqual({ initiativeModifier: 0, attacksPerAction: 1 });
    expect(result.get('b')).toStrictEqual({ initiativeModifier: 0, attacksPerAction: 1 });
  });

  test('fail when the sheets cannot be read, instead of rolling as if they were plain', async () => {
    for (const error of [{ code: 'x' }, null]) {
      const { fighters } = setup({ reply: { data: null, error } });
      await expect(fighters.of(TABLE, [at({ id: 'a', characterId: HERO })])).rejects.toThrow(
        'sheet lookup failed',
      );
    }
  });
});

describe('the features a fighter counts between rests', () => {
  const columns = toColumns(
    makeCharacter({
      id: HERO,
      classes: [{ classId: 'fighter', subclassId: null, level: 2, hitPointRolls: [] }],
    }),
  );
  const rows = [sheet(HERO, columns.data)];
  const featuresOf = async (over: Parameters<typeof setup>[0]) => {
    const { fighters, worn } = setup({ rows, ...over });
    const found = await fighters.of(TABLE, [at({ id: 't1', characterId: HERO })]);
    return { worn, spent: found.get('t1')?.features?.map(({ id, spent }) => [id, spent]) };
  };

  test('come with what it has spent, which is none until it uses them', async () => {
    const wearReply = {
      data: [{ character_id: HERO, spent_features: { 'second-wind': 1 } }],
      error: null,
    };
    expect(await featuresOf({ wearReply })).toStrictEqual({
      worn: [[HERO]],
      spent: [
        ['second-wind', 1],
        ['action-surge', 0],
      ],
    });
    expect((await featuresOf({})).spent).toStrictEqual([
      ['second-wind', 0],
      ['action-surge', 0],
    ]);
  });

  test('are not asked for when nobody has any, and a failure to read them is told', async () => {
    const plain = makeCharacter({
      id: HERO,
      classes: [{ classId: 'wizard', subclassId: null, level: 2, hitPointRolls: [] }],
    });
    const { worn, spent } = await featuresOf({ rows: [sheet(HERO, toColumns(plain).data)] });
    expect([worn, spent]).toStrictEqual([[], []]);
    const failed = 'wear lookup failed';
    const row = { character_id: HERO, spent_features: {} };
    await expect(featuresOf({ wearReply: { data: null, error: null } })).rejects.toThrow(failed);
    await expect(featuresOf({ wearReply: { data: [row], error: {} } })).rejects.toThrow(failed);
  });
});

describe('a barbarian, a monk and a rogue', () => {
  const columns = toColumns(
    makeCharacter({
      id: HERO,
      classes: [classLevels('barbarian', 1)],
      baseAbilityScores: abilityScores(16, 14, 10, 10, 10, 10),
      equipment: [worn('greataxe'), worn('longbow')],
    }),
  );
  const fighting = async (conditions: string[]) => {
    const { fighters } = setup({ rows: [sheet(HERO, columns.data)] });
    const found = await fighters.of(TABLE, [
      at({ id: 't1', characterId: HERO, conditions }),
      at({ id: 't2', characterId: null, conditions: ['raging'] }),
    ]);
    const fighter = found.get('t1');
    return {
      resistances: fighter?.defences?.resistances,
      saves: fighter?.saveAdvantages,
      dice: fighter?.attacks?.map(({ damage }) => damage[0]?.dice),
    };
  };

  test('in its rage resists blows, saves better with Strength and hits harder with it', async () => {
    const calm = await fighting(['prone']);
    expect(calm).toMatchObject({ resistances: [], saves: [] });
    expect(await fighting(['raging'])).toStrictEqual({
      resistances: ['bludgeoning', 'piercing', 'slashing'],
      saves: ['str'],
      dice: ['1d12+5', '1d8+2', '6'],
    });
    expect(calm.dice).toStrictEqual(['1d12+3', '1d8+2', '4']);
  });

  test('of a cleric knows what its Divine Spark rolls', async () => {
    const cleric = toColumns(makeCharacter({ id: HERO, classes: [classLevels('cleric', 7)] }));
    const { fighters } = setup({ rows: [sheet(HERO, cleric.data)] });
    const found = await fighters.of(TABLE, [at({ id: 't1', characterId: HERO })]);
    expect(found.get('t1')?.divineSpark).toMatch(/^2d8/);
  });

  test('spends of the counter that its features share', async () => {
    const monk = toColumns(makeCharacter({ id: HERO, classes: [classLevels('monk', 2)] }));
    const wearReply = { data: [{ character_id: HERO, spent_features: { focus: 1 } }], error: null };
    const { fighters } = setup({ rows: [sheet(HERO, monk.data)], wearReply });
    const found = await fighters.of(TABLE, [at({ id: 't1', characterId: HERO })]);
    expect(found.get('t1')?.features?.map(({ spent }) => spent)).toStrictEqual([
      0, 1, 0, 0, 0, 1, 1,
    ]);
  });

  test('is not asked what it has spent when it counts nothing', async () => {
    const rogue = toColumns(makeCharacter({ id: HERO, classes: [classLevels('rogue', 2)] }));
    const { fighters, worn: asked } = setup({ rows: [sheet(HERO, rogue.data)] });
    await fighters.of(TABLE, [at({ id: 't1', characterId: HERO })]);
    expect(asked).toStrictEqual([]);
  });
});
