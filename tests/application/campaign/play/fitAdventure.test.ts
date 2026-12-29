import { expect, test } from 'vitest';
import type { DossierError } from '../../../../src/application/campaign/dossier/DossierRepository';
import { dossierErrorMessage } from '../../../../src/application/campaign/dossier/dossierMessages';
import { type FitDeps, hardnessOf } from '../../../../src/application/campaign/play/fitAdventure';
import type { Dossier } from '../../../../src/domain/campaign/dossier/Dossier';
import { makeDossier } from '../../../domain/campaign/dossier/dossierFixtures';

const [encounter] = makeDossier().encounters;
const fight = (count: number) => ({
  ...encounter!,
  foeList: count === 0 ? [] : [{ monsterId: 'rat', count }],
});
const adventure = makeDossier({ encounters: [fight(9), fight(1), fight(0)] });

type Options = {
  dossier?: Dossier | null;
  unread?: boolean;
  party?: readonly { name: string; level: number }[] | null;
  broken?: boolean;
  refused?: DossierError;
};

function deps(options: Options = {}) {
  const saved: { campaignId: string; dossier: Dossier; version: number }[] = [];
  const party = options.party === undefined ? [{ name: 'Ada', level: 1 }] : options.party;
  const value: FitDeps = {
    dossiers: {
      load: async () =>
        options.unread
          ? { ok: false, error: 'network' }
          : {
              ok: true,
              value: {
                dossier: options.dossier === undefined ? adventure : options.dossier,
                version: 7,
              },
            },
      save: async (campaignId, dossier, version) => {
        if (options.refused) return { ok: false, error: options.refused };
        saved.push({ campaignId, dossier, version });
        return { ok: true, value: version + 1 };
      },
    },
    ending: {
      read: async () =>
        party === null
          ? { ok: false, error: 'forbidden' }
          : { ok: true, value: { ended: false, beaten: [], party } },
    },
    compendium: {
      monsters: async () => {
        if (options.broken) throw new Error('offline');
        return {
          entries: [{ id: 'rat', name: 'Rata', type: 'beast', challengeRating: 0.125 }],
        } as never;
      },
    },
    profiles: {
      load: async () => ({ encounterXpBudget: [{ low: 50, moderate: 75, high: 100 }] }) as never,
    },
  };
  return { value, saved };
}

test('counts the fights that are too much, and fits them when asked', async () => {
  const { value, saved } = deps();
  const hardness = await hardnessOf(value, 'c1');
  expect(hardness).toMatchObject({ hard: 1, fights: 2 });
  expect(saved).toStrictEqual([]);
  expect(await hardness?.adapt()).toBeNull();
  expect(saved).toMatchObject([{ campaignId: 'c1', version: 7 }]);
  expect(saved[0]?.dossier.encounters.map(({ foeList }) => foeList[0]?.count)).toStrictEqual([
    4,
    1,
    undefined,
  ]);
});

test('says why it could not be saved', async () => {
  const hardness = await hardnessOf(deps({ refused: 'conflict' }).value, 'c1');
  expect(await hardness?.adapt()).toBe(dossierErrorMessage('conflict'));
});

test.each<[string, Options]>([
  ['no fight is too much', { party: Array.from({ length: 3 }, () => ({ name: 'Ada', level: 1 })) }],
  ['there is no adventure', { dossier: null }],
  ['the adventure cannot be read', { unread: true }],
  ['the group cannot be read', { party: null }],
  ['nobody sits at the table', { party: [] }],
  ['the bestiary cannot be read', { broken: true }],
])('says nothing when %s', async (_name, options) => {
  expect(await hardnessOf(deps(options).value, 'c1')).toBeNull();
});
