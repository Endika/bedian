import type { ProfileSource } from '../../src/application/character/wizard/ProfileSource';
import type { RandomSource } from '../../src/application/character/wizard/RandomSource';
import type { RuleProfile } from '../../src/domain/rules/RuleProfile';
import { srdProfile } from '../domain/character/characterFixtures';

let shared: Promise<RuleProfile> | null = null;

/** The real SRD profile, resolved once for the whole test file. */
export const sharedProfile = (): Promise<RuleProfile> => {
  shared ??= srdProfile();
  return shared;
};

export type FakeProfiles = ProfileSource & {
  calls: number;
  /** Makes the next `count` loads fail. */
  failNext(count?: number): void;
};

export function createFakeProfiles(override?: RuleProfile): FakeProfiles {
  let failures = 0;
  const source: FakeProfiles = {
    calls: 0,
    failNext(count = 1) {
      failures = count;
    },
    async load() {
      source.calls += 1;
      if (failures > 0) {
        failures -= 1;
        throw new Error('offline');
      }
      return override ?? sharedProfile();
    },
  };
  return source;
}

export const FAKE_SEED = 20261212;
export const FAKE_CHARACTER_ID = '3b241101-e2bb-4255-8caf-4136c566a962';

export function createFakeRandom(seed = FAKE_SEED, characterId = FAKE_CHARACTER_ID): RandomSource {
  return { seed: () => seed, characterId: () => characterId };
}
