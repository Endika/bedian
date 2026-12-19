import { describe, expect, test } from 'vitest';
import { toColumns } from '../../../src/application/character/characterDto';
import { srdCombatStats } from '../../../src/domain/mechanics/srd/combatStats';
import { srdDerivation } from '../../../src/domain/mechanics/srd/srdDerivation';
import { SHEET_COLUMNS } from '../../../src/infrastructure/supabase/characterSheet';
import {
  type CombatStatsOf,
  createServerFighters,
  type ServerFightersApi,
} from '../../../src/infrastructure/supabase/serverFighters';
import { full } from '../../application/ai/contextFixtures';
import { abilityScores, makeCharacter } from '../../domain/character/characterFixtures';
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
    expect((await fighters.of('srd-5.2', [token])).get('t1')).toStrictEqual({
      initiativeModifier: derived.initiative,
      attacksPerAction: derived.attacksPerAction,
    });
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

  test('a creature of the bestiary is what its stat block says', async () => {
    const { fighters, asked } = setup();
    const token = at({ id: 't2', side: 'foe', ownerId: null, monsterId: monster?.id ?? null });
    expect((await fighters.of('srd-5.2', [token])).get('t2')).toStrictEqual({
      initiativeModifier: monster?.initiative.modifier,
      attacksPerAction: monster?.attacksPerAction,
    });
    expect(asked).toStrictEqual([]);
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
