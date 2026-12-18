import { describe, expect, test } from 'vitest';
import { CONDITION_IDS } from '../../../src/application/board/table/conditionLabels';
import { createSrdProfileSource } from '../../../src/infrastructure/character/srdProfileSource';
import { createSrdRuleProfiles } from '../../../src/infrastructure/character/srdRuleProfiles';
import { createServerConditions } from '../../../src/infrastructure/supabase/serverConditions';

const srd = createSrdRuleProfiles(createSrdProfileSource());

describe('the conditions of the server', () => {
  test('are those of the SRD profile but exhaustion, which a token counts in levels', async () => {
    const ids = await createServerConditions(srd).idsOf('srd-5.2');
    expect(ids).toHaveLength(14);
    expect(ids).not.toContain('exhaustion');
  });

  test('are the ones the table names, in the same order and with the names of the profile', async () => {
    const profile = await createSrdProfileSource().load();
    const ids = await createServerConditions(srd).idsOf('srd-5.2');
    expect(CONDITION_IDS.map(({ id }) => id)).toStrictEqual(ids);
    expect(CONDITION_IDS.map(({ name }) => name)).toStrictEqual(
      ids?.map((id) => profile.conditions.find((condition) => condition.id === id)?.name),
    );
  });

  test('are none for a profile the server does not know', async () => {
    expect(await createServerConditions(srd).idsOf('house')).toBeNull();
  });
});
