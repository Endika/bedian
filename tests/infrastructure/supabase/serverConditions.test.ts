import { describe, expect, test } from 'vitest';
import {
  CONDITION_IDS,
  TOKEN_CONDITIONS,
} from '../../../src/application/board/table/conditionLabels';
import { createSrdProfileSource } from '../../../src/infrastructure/character/srdProfileSource';
import { createSrdRuleProfiles } from '../../../src/infrastructure/character/srdRuleProfiles';
import { createServerConditions } from '../../../src/infrastructure/supabase/serverConditions';

const srd = createSrdRuleProfiles(createSrdProfileSource());

describe('the conditions of the server', () => {
  test('are those of the SRD profile but exhaustion, which a token counts in levels, and the ones that are not of the rules', async () => {
    const ids = await createServerConditions(srd).idsOf('srd-5.2');
    expect(ids).toHaveLength(18);
    expect(ids?.slice(-4)).toStrictEqual([
      'surrendered',
      'raging',
      'innate-sorcery',
      'concentrating',
    ]);
    expect(ids).not.toContain('exhaustion');
  });

  test('are the ones the table names, in the same order and with the names of the profile', async () => {
    const profile = await createSrdProfileSource().load();
    const ids = await createServerConditions(srd).idsOf('srd-5.2');
    expect(TOKEN_CONDITIONS.map(({ id }) => id)).toStrictEqual(ids);
    expect(CONDITION_IDS.map(({ name }) => name)).toStrictEqual(
      ids
        ?.slice(0, -4)
        .map((id) => profile.conditions.find((condition) => condition.id === id)?.name),
    );
  });

  test('are none for a profile the server does not know', async () => {
    expect(await createServerConditions(srd).idsOf('house')).toBeNull();
  });
});
