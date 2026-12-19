import { describe, expect, test } from 'vitest';
import { toColumns } from '../../../src/application/character/characterDto';
import type { ServerVitalsApi } from '../../../src/infrastructure/supabase/serverPartyVitals';
import { createServerSkillBonuses } from '../../../src/infrastructure/supabase/serverSkillBonuses';
import {
  abilityScores,
  classLevels,
  makeCharacter,
  srdProfile,
} from '../../domain/character/characterFixtures';

const profile = await srdProfile();
const ALDARA = 'a1000000-0000-4000-8000-000000000001';

const sheet = (profileId = 'srd-5.2') => {
  const character = makeCharacter({
    id: ALDARA,
    classes: [classLevels('rogue', 4)],
    baseAbilityScores: abilityScores(10, 16, 12, 14, 13, 8),
    proficiencies: {
      skillIds: ['perception'],
      expertiseSkillIds: [],
      toolIds: [],
      backgroundToolId: null,
      languageIds: [],
      weaponIds: [],
    },
  });
  const { schemaVersion, data } = toColumns(character);
  return {
    id: ALDARA,
    profile_id: profileId,
    schema_version: schemaVersion,
    data,
    updated_at: '2026-12-13T00:00:00Z',
  };
};
type Row = ReturnType<typeof sheet>;

function setup(answer: { data: Row[] | null; error: { code: string } | null }) {
  const asked: unknown[][] = [];
  const api: Pick<ServerVitalsApi, 'from'> = {
    from: (table) => ({
      select: (columns) => ({
        in: (column, ids) => ({
          eq: async (profileColumn, id) => {
            asked.push([table, columns, column, ids, profileColumn, id]);
            return answer;
          },
        }),
      }),
    }),
  };
  const loaded: string[] = [];
  const skills = createServerSkillBonuses(api, {
    load: async (id) => {
      loaded.push(id);
      return id === 'srd-5.2' ? profile : null;
    },
  });
  return { skills, asked, loaded };
}

describe('the skill bonuses of a token', () => {
  test('are those of the sheet of its character, read by its id and the profile', async () => {
    const { skills, asked } = setup({ data: [sheet()], error: null });
    const bonuses = await skills.of('srd-5.2', { characterId: ALDARA, monsterId: null });
    expect(bonuses.get('perception')).toBe(1 + 2);
    expect(bonuses.get('stealth')).toBe(3);
    expect(asked).toStrictEqual([
      [
        'characters',
        'id, profile_id, schema_version, data, updated_at',
        'id',
        [ALDARA],
        'profile_id',
        'srd-5.2',
      ],
    ]);
  });

  test('are those of the stat block of its creature when it has no character, and nothing is read from a sheet', async () => {
    const { skills, asked } = setup({ data: null, error: { code: 'x' } });
    const bonuses = await skills.of('srd-5.2', { characterId: null, monsterId: 'ape' });
    expect(bonuses.get('perception')).toBe(3);
    expect(bonuses.get('athletics')).toBe(5);
    expect(bonuses.get('stealth')).toBe(2);
    expect(asked).toStrictEqual([]);
  });

  test('are 0 in every skill when it has neither, or its creature is not in the bestiary', async () => {
    const { skills } = setup({ data: null, error: null });
    for (const monsterId of [null, 'no-such-creature']) {
      const bonuses = await skills.of('srd-5.2', { characterId: null, monsterId });
      expect(bonuses.size).toBe(18);
      expect([...bonuses.values()].every((bonus) => bonus === 0)).toBe(true);
    }
  });

  test.each([
    ['a failed read', { data: null, error: { code: 'x' } }],
    ['a read that answers nothing', { data: null, error: null }],
    ['an error that comes with a sheet', { data: [sheet()], error: { code: 'x' } }],
    ['a sheet that is not there', { data: [], error: null }],
    ['a sheet that cannot be read', { data: [{ ...sheet(), data: { name: 3 } }], error: null }],
  ] as const)('fail on %s', async (_, answer) => {
    const { skills } = setup(answer as never);
    await expect(skills.of('srd-5.2', { characterId: ALDARA, monsterId: null })).rejects.toThrow(
      'sheet unreadable',
    );
  });

  test('fail for a profile that is not known, without reading anything', async () => {
    const { skills, asked, loaded } = setup({ data: [sheet()], error: null });
    await expect(skills.of('house', { characterId: ALDARA, monsterId: null })).rejects.toThrow(
      'profile unknown',
    );
    expect(loaded).toStrictEqual(['house']);
    expect(asked).toStrictEqual([]);
  });
});
