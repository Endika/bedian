import { expect, test } from 'vitest';
import { serializeOwnData } from '../../../src/application/account/exportFile';
import { makeDossier } from '../../domain/campaign/dossier/dossierFixtures';

const data = {
  userId: 'u1',
  email: 'a@b',
  displayName: 'ana',
  createdAt: '2026-12-11',
  dieColor: 'azure',
};

test('serializes the own data, the characters, the campaigns, the maps, the rolls and the files as indented JSON', () => {
  const character = {
    id: 'c1',
    profileId: 'srd-5.2',
    schemaVersion: 1,
    createdAt: '2026-12-11',
    updatedAt: '2026-12-12',
    data: { name: 'Aldara' },
  };
  const campaign = {
    id: 'k1',
    title: 'Mesa de pruebas',
    profileId: 'srd-5.2',
    kind: 'sandbox' as const,
    createdAt: '2026-12-13',
    playMode: 'heroe' as const,
    gmMode: 'humano' as const,
    lines: ['sin sangre'],
    veils: ['miedo'],
    romance: true,
    distanceUnit: 'ft' as const,
    replyLength: 'detallado' as const,
    barColors: ['#111111', '#222222', '#333333'] as const,
    role: 'gm' as const,
    memberCount: 1,
    ownedByYou: true,
  };
  const map = {
    id: 'm1',
    name: 'Cripta',
    schemaVersion: 1,
    backgroundAssetId: null,
    createdAt: '2026-12-13',
    updatedAt: '2026-12-14',
    data: { width: 10 },
  };
  const roll = { id: 'r1', total: 4 } as never;
  const seat = {
    campaignId: 'c1',
    controller: 'player',
    position: 2,
    characters: [{ id: 'k1', principal: true }],
  } as const;
  const dossier = {
    campaignId: 'k1',
    version: 2,
    updatedAt: '2026-12-22T10:00:00Z',
    dossier: makeDossier(),
  };
  const copilot = { proposals: [{ id: 'p1' }], narrations: [{ id: 'n1' }] };
  const event = { campaign_id: 'c1', seq: 1, kind: 'message' };
  const session = { campaign_id: 'c1', number: 1, summary_gm: 'secreto' };
  const secret = { rollId: 'r1', salt: 'ab' } as never;
  const file = {
    id: 'f1',
    kind: 'image',
    bytes: 10,
    width: 1,
    height: 2,
    status: 'ready',
    createdAt: '2026-12-21',
  } as const;
  const wear = { character_id: 'p1', spent_hit_dice: { '8': 2 } };
  expect(
    serializeOwnData(
      data,
      [character],
      [campaign],
      [seat],
      [dossier],
      [map],
      [roll],
      [secret],
      [file],
      copilot,
      [event],
      [session],
      [wear],
    ),
  ).toBe(
    JSON.stringify(
      {
        ...data,
        characters: [character],
        campaigns: [campaign],
        seats: [seat],
        dossiers: [dossier],
        maps: [map],
        rolls: [roll],
        rollSecrets: [secret],
        assets: [file],
        copilot,
        gameEvents: [event],
        gameSessions: [session],
        characterWear: [wear],
      },
      null,
      2,
    ),
  );
  expect(
    serializeOwnData(
      data,
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      { proposals: [], narrations: [] },
      [],
      [],
      [],
    ),
  ).toBe(
    '{\n  "userId": "u1",\n  "email": "a@b",\n  "displayName": "ana",\n  "createdAt": "2026-12-11",\n  "dieColor": "azure",\n  "characters": [],\n  "campaigns": [],\n  "seats": [],\n  "dossiers": [],\n  "maps": [],\n  "rolls": [],\n  "rollSecrets": [],\n  "assets": [],\n  "copilot": {\n    "proposals": [],\n    "narrations": []\n  },\n  "gameEvents": [],\n  "gameSessions": [],\n  "characterWear": []\n}',
  );
});
