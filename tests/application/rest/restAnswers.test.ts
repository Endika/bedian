import { describe, expect, test } from 'vitest';
import { dayFromJson, previewFromJson } from '../../../src/application/rest/restAnswers';

const member = {
  characterId: 'c1',
  name: 'Ana',
  kind: 'rests',
  chosen: true,
  hitPoints: { from: 3, to: 12, max: 12 },
  temporaryHitPoints: { from: 2, to: 0 },
  exhaustion: { from: 2, to: 1 },
  dice: null,
};

describe('the day', () => {
  test('is read, and what the answer says besides is ignored', () => {
    expect(dayFromJson({ day: 4, replayed: true })).toBe(4);
  });

  test.each([[{ day: 1.5 }], [{}], [null], ['4']])('is nothing in %j', (raw) => {
    expect(dayFromJson(raw)).toBeNull();
  });
});

describe('the preview', () => {
  test('reads each member, with what is not known as null', () => {
    const bare = {
      ...member,
      characterId: 'c2',
      kind: 'unreadable',
      chosen: false,
      hitPoints: null,
      temporaryHitPoints: null,
      exhaustion: null,
      dice: '1d4',
    };
    expect(previewFromJson({ day: 2, members: [member, bare], more: 1 })).toStrictEqual({
      day: 2,
      members: [member, bare],
    });
  });

  test.each(['rests', 'wakes', 'refused', 'out', 'unreadable'])(
    'reads a member that %s',
    (kind) => {
      expect(previewFromJson({ day: 2, members: [{ ...member, kind }] })?.members[0]?.kind).toBe(
        kind,
      );
    },
  );

  test.each([
    [{ day: 2 }],
    [{ day: 2, members: [{ ...member, kind: 'sleeps' }] }],
    [{ day: 2, members: [{ ...member, kind: '' }] }],
    [{ day: 2, members: [{ ...member, chosen: 'yes' }] }],
    [{ day: 2, members: [{ ...member, hitPoints: { from: 1, to: 2 } }] }],
    [{ day: 2, members: [{ ...member, name: 3 }] }],
    [{ day: 2, members: [3] }],
    [null],
  ])('is nothing in %j', (raw) => {
    expect(previewFromJson(raw)).toBeNull();
  });
});
