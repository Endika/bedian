import { expect, test } from 'vitest';
import { type HealArrivalDeps, healArrival } from '../../../src/application/campaign/healArrival';
import { deriveStats } from '../../../src/domain/character/deriveStats';
import { fighterCharacter } from '../../domain/character/creationFixtures';
import { createFakeProfiles } from '../../fakes/fakeProfiles';

const stored = {
  character: fighterCharacter({ hitPoints: { current: 0, temporary: 0 } }),
  profileId: 'srd-5.2',
  updatedAt: '2026-12-25T10:00:00Z',
};

function setup(over: Partial<HealArrivalDeps> = {}) {
  const healed: unknown[] = [];
  const profiles = createFakeProfiles();
  const run = () =>
    healArrival(
      {
        characters: { getInParty: async () => ({ ok: true, value: stored }) },
        profiles,
        seats: {
          healArrival: async (...args) => {
            healed.push(args);
            return { ok: true, value: null };
          },
        },
        ...over,
      },
      'seat',
      'c1',
    );
  return { run, healed, profiles };
}

test('gives back all the hit points its sheet has', async () => {
  const { run, healed, profiles } = setup();
  expect(await run()).toStrictEqual({ ok: true, value: null });
  const { maxHitPoints } = deriveStats(stored.character, await profiles.load());
  expect(maxHitPoints).toBeGreaterThan(0);
  expect(healed).toStrictEqual([['seat', 'c1', maxHitPoints]]);
});

test('heals nobody when the sheet or the rules cannot be read, and says why', async () => {
  const reading = (answer: Awaited<ReturnType<HealArrivalDeps['characters']['getInParty']>>) =>
    setup({ characters: { getInParty: async () => answer } });
  const cases = [
    [reading({ ok: false, error: 'network' }), 'network'],
    [reading({ ok: false, error: 'invalid' }), 'unknown'],
    [reading({ ok: true, value: null }), 'forbidden'],
    [setup({ profiles: { load: () => Promise.reject(new Error('offline')) } }), 'network'],
  ] as const;
  for (const [{ run, healed }, error] of cases) {
    expect(await run()).toStrictEqual({ ok: false, error });
    expect(healed).toStrictEqual([]);
  }
});
