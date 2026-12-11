import { expect, test } from 'vitest';
import { serializeOwnData } from '../../../src/application/account/exportFile';

const data = { userId: 'u1', email: 'a@b', displayName: 'ana', createdAt: '2026-12-11' };

test('serializes the own data, the characters and the campaigns as indented JSON', () => {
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
  expect(serializeOwnData(data, [character], [campaign])).toBe(
    JSON.stringify({ ...data, characters: [character], campaigns: [campaign] }, null, 2),
  );
  expect(serializeOwnData(data, [], [])).toBe(
    '{\n  "userId": "u1",\n  "email": "a@b",\n  "displayName": "ana",\n  "createdAt": "2026-12-11",\n  "characters": [],\n  "campaigns": []\n}',
  );
});
