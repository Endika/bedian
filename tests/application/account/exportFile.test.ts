import { expect, test } from 'vitest';
import { type OwnDataSources, ownDataFile } from '../../../src/application/account/exportFile';
import { accountErrorMessage } from '../../../src/application/account/messages';
import { mapErrorMessage } from '../../../src/application/board/messages';
import { dossierErrorMessage } from '../../../src/application/campaign/dossier/dossierMessages';
import { campaignErrorMessage } from '../../../src/application/campaign/messages';
import { seatErrorMessage } from '../../../src/application/campaign/seatMessages';
import { characterErrorMessage } from '../../../src/application/character/messages';
import { diceErrorMessage } from '../../../src/application/dice/messages';

const own = {
  userId: 'u1',
  email: 'a@b',
  displayName: 'ana',
  createdAt: '2026-12-11',
  dieColor: 'azure',
};

/** Every reader of the file answers its own name, except the one that fails. */
function sources(failing?: string, error = 'network'): OwnDataSources {
  const reader = (name: string) => async () =>
    name === failing ? { ok: false, error } : { ok: true, value: [name], data: own };
  return {
    account: { exportOwnData: reader('account') },
    characters: { exportAll: reader('characters') },
    campaigns: { exportAll: reader('campaigns') },
    seats: { exportMine: reader('seats') },
    dossiers: { exportMine: reader('dossiers') },
    towns: { exportMine: reader('townsfolk') },
    maps: { exportAll: reader('maps') },
    dice: { exportMine: reader('rolls'), exportSecretsMine: reader('rollSecrets') },
    assets: { exportMine: reader('assets') },
    copilot: { exportMine: reader('copilot') },
    gameLog: {
      exportMine: reader('gameEvents'),
      exportSessions: reader('gameSessions'),
      exportWear: reader('characterWear'),
    },
  } as unknown as OwnDataSources;
}

test('the file holds the account and everything kept of the person, each part under its name', async () => {
  const parts = [
    'characters',
    'campaigns',
    'seats',
    'dossiers',
    'townsfolk',
    'maps',
    'rolls',
    'rollSecrets',
    'assets',
    'copilot',
    'gameEvents',
    'gameSessions',
    'characterWear',
  ];
  const file = { ...own, ...Object.fromEntries(parts.map((name) => [name, [name]])) };
  expect(await ownDataFile(sources())).toStrictEqual({
    ok: true,
    text: JSON.stringify(file, null, 2),
  });
});

test.each([
  ['account', 'network', accountErrorMessage('network')],
  ['characters', 'too_many', characterErrorMessage('too_many')],
  ['campaigns', 'too_many', campaignErrorMessage('too_many')],
  ['seats', 'network', seatErrorMessage('network')],
  ['dossiers', 'network', dossierErrorMessage('network')],
  ['townsfolk', 'network', accountErrorMessage('network')],
  ['maps', 'too_many', mapErrorMessage('too_many')],
  ['rolls', 'network', diceErrorMessage('network')],
  ['rollSecrets', 'network', diceErrorMessage('network')],
  ['assets', 'network', accountErrorMessage('network')],
  ['copilot', 'forbidden', accountErrorMessage('unknown')],
  ['gameEvents', 'network', accountErrorMessage('network')],
  ['gameSessions', 'network', accountErrorMessage('network')],
  ['characterWear', 'network', accountErrorMessage('network')],
])('there is no file when "%s" cannot be read (%s)', async (name, error, message) => {
  expect(await ownDataFile(sources(name, error))).toStrictEqual({ ok: false, message });
});
