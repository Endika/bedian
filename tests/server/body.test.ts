import { describe, expect, test } from 'vitest';
import { reader } from '../../src/domain/shared/schema';
import { parseCampaignBody, uuid, viewer, written, writtenOrBlank } from '../../src/server/body';

const ID = 'A0000000-0000-4000-8000-00000000000F';
const read = <T>(parse: (value: unknown) => T, value: unknown) => reader(parse)(value);

describe('the readers of a body', () => {
  test('uuid takes an id, in lower case', () => {
    expect([read(uuid, ID), read(uuid, 'x'), read(uuid, 5)]).toStrictEqual([
      ID.toLowerCase(),
      null,
      null,
    ]);
  });

  test('written trims a text, counts its characters and takes none that cannot be seen', () => {
    for (const parse of [written(2), writtenOrBlank(2)]) {
      expect(read(parse, ' 🐸🐸\n')).toBe('🐸🐸');
      for (const value of ['abc', 'a\u0007', 5, undefined]) expect(read(parse, value)).toBeNull();
    }
    expect([read(written(2), ' '), read(writtenOrBlank(2), ' ')]).toStrictEqual([null, '']);
  });

  test('a viewer is the group, the game master or somebody', () => {
    expect(['party', 'gm', ID, 'all'].map((value) => read(viewer, value))).toStrictEqual([
      'party',
      'gm',
      ID.toLowerCase(),
      null,
    ]);
  });

  test('a body may only say the campaign', () => {
    expect(parseCampaignBody({ campaignId: ID, x: 1 })).toStrictEqual({
      campaignId: ID.toLowerCase(),
    });
    expect(parseCampaignBody({})).toBeNull();
  });
});
