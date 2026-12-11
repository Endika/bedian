import { expect, test } from 'vitest';
import { serializeOwnData } from '../../../src/application/account/exportFile';

const data = { userId: 'u1', email: 'a@b', displayName: 'ana', createdAt: '2026-12-11' };

test('serializes the own data, the characters, the campaigns and the rolls as indented JSON', () => {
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
    role: 'gm' as const,
    memberCount: 1,
    ownedByYou: true,
  };
  const roll = { id: 'r1', total: 4 } as never;
  const secret = { rollId: 'r1', salt: 'ab' } as never;
  expect(serializeOwnData(data, [character], [campaign], [roll], [secret])).toBe(
    JSON.stringify(
      {
        ...data,
        characters: [character],
        campaigns: [campaign],
        rolls: [roll],
        rollSecrets: [secret],
      },
      null,
      2,
    ),
  );
  expect(serializeOwnData(data, [], [], [], [])).toBe(
    '{\n  "userId": "u1",\n  "email": "a@b",\n  "displayName": "ana",\n  "createdAt": "2026-12-11",\n  "characters": [],\n  "campaigns": [],\n  "rolls": [],\n  "rollSecrets": []\n}',
  );
});
