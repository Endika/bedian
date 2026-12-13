import { describe, expect, test } from 'vitest';
import {
  createSrdRuleProfiles,
  SRD_PROFILE_ID,
} from '../../../src/infrastructure/character/srdRuleProfiles';
import { full } from '../../application/ai/contextFixtures';

describe('the rule profiles of the SRD', () => {
  test('answer the SRD profile with the rules the source loads', async () => {
    const profiles = createSrdRuleProfiles({ load: async () => full });
    expect(SRD_PROFILE_ID).toBe('srd-5.2');
    expect(await profiles.load('srd-5.2')).toBe(full);
  });

  test('answer null for any other profile, without loading anything', async () => {
    let loads = 0;
    const profiles = createSrdRuleProfiles({
      load: async () => {
        loads += 1;
        return full;
      },
    });
    expect(await profiles.load('house-rules')).toBeNull();
    expect(await profiles.load('')).toBeNull();
    expect(loads).toBe(0);
  });
});
