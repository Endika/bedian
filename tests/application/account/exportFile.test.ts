import { expect, test } from 'vitest';
import { serializeOwnData } from '../../../src/application/account/exportFile';

test('serializes the own data as indented JSON', () => {
  const data = { userId: 'u1', email: 'a@b', displayName: 'ana', createdAt: '2026-12-11' };
  expect(serializeOwnData(data)).toBe(
    '{\n  "userId": "u1",\n  "email": "a@b",\n  "displayName": "ana",\n  "createdAt": "2026-12-11"\n}',
  );
});
