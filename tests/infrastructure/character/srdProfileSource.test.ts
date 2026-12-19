import { describe, expect, test, vi } from 'vitest';
import type { RuleProfile } from '../../../src/domain/rules/RuleProfile';
import {
  createSrdProfileSource,
  createSrdTableProfileSource,
} from '../../../src/infrastructure/character/srdProfileSource';
import { createSrdRuleProfiles } from '../../../src/infrastructure/character/srdRuleProfiles';
import { createServerBestiary } from '../../../src/infrastructure/supabase/serverBestiary';

describe('the source of the SRD profile', () => {
  test('leaves the monsters out for making a character', async () => {
    const profile = await createSrdProfileSource().load();
    expect(profile.classes.length).toBeGreaterThan(0);
    expect(profile.monsters).toEqual([]);
  });

  test('loads once, and again after a failure', async () => {
    const profile = {} as RuleProfile;
    const load = vi
      .fn<() => Promise<RuleProfile>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(profile);
    const source = createSrdProfileSource(load);
    await expect(source.load()).rejects.toThrow('offline');
    expect(await source.load()).toBe(profile);
    expect(await source.load()).toBe(profile);
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe('the source of the SRD profile for a table', () => {
  test('gives the server the hit points of a creature of the bestiary', async () => {
    const bestiary = createServerBestiary(createSrdRuleProfiles(createSrdTableProfileSource()));
    expect(await bestiary.averageHitPoints('srd-5.2', 'goblin-warrior')).toBe(10);
  });
});
