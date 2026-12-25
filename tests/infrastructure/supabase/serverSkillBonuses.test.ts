import { describe, expect, test } from 'vitest';
import { toColumns } from '../../../src/application/character/characterDto';
import type { ServerVitalsApi } from '../../../src/infrastructure/supabase/serverPartyVitals';
import {
  createServerCheckBonuses,
  createServerSkillBonuses,
} from '../../../src/infrastructure/supabase/serverSkillBonuses';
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
  const profiles = {
    load: async (id: string) => {
      loaded.push(id);
      return id === 'srd-5.2' ? profile : null;
    },
  };
  return {
    skills: createServerSkillBonuses(api, profiles),
    checks: createServerCheckBonuses(api, profiles),
    asked,
    loaded,
  };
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

  test.each([['a read that answers nothing', { data: null, error: null }]] as const)(
    'fail on %s',
    async (_, answer) => {
      const { skills } = setup(answer as never);
      await expect(skills.of('srd-5.2', { characterId: ALDARA, monsterId: null })).rejects.toThrow(
        'sheet unreadable',
      );
    },
  );

  test('fail for a profile that is not known, without reading anything', async () => {
    const { skills, asked, loaded } = setup({ data: [sheet()], error: null });
    await expect(skills.of('house', { characterId: ALDARA, monsterId: null })).rejects.toThrow(
      'profile unknown',
    );
    expect(loaded).toStrictEqual(['house']);
    expect(asked).toStrictEqual([]);
  });
});

describe('the bonus of each check of a character', () => {
  test('are those of the skills, the abilities and the saving throws of its sheet', async () => {
    const { checks, asked } = setup({ data: [sheet()], error: null });
    const bonuses = await checks.of('srd-5.2', ALDARA);
    expect(bonuses.get('death')).toBe(0);
    expect(bonuses.get('perception')).toBe(1 + 2);
    expect(bonuses.get('dex')).toBe(3);
    expect(bonuses.get('save-dex')).toBe(3 + 2);
    expect(bonuses.get('save-wis')).toBe(1);
    expect(asked).toMatchObject([
      ['characters', expect.anything(), 'id', [ALDARA], 'profile_id', 'srd-5.2'],
    ]);
  });

  test('fail when the sheet or the profile cannot be read', async () => {
    const lost = setup({ data: [], error: null }).checks;
    await expect(lost.of('srd-5.2', ALDARA)).rejects.toThrow('sheet unreadable');
    await expect(lost.of('house', ALDARA)).rejects.toThrow('profile unknown');
  });
});
