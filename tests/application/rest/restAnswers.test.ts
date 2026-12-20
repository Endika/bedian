import { describe, expect, test } from 'vitest';
import {
  dayFromJson,
  hitDiceFromJson,
  previewFromJson,
  spentFromJson,
} from '../../../src/application/rest/restAnswers';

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

const shortMember = {
  starts: true,
  dice: [
    { sides: 8, total: 3, left: 2 },
    { sides: 10, total: 5, left: 5 },
  ],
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
      members: [
        { ...member, short: null },
        { ...bare, short: null },
      ],
    });
  });

  test('reads what a short rest is for each member, when the server says it', () => {
    expect(
      previewFromJson({ day: 2, members: [{ ...member, short: shortMember, extra: 1 }] }),
    ).toStrictEqual({ day: 2, members: [{ ...member, short: shortMember }] });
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
    [{ day: 2, members: [{ ...member, short: 3 }] }],
    [{ day: 2, members: [{ ...member, short: { starts: 'yes', dice: [] } }] }],
    [{ day: 2, members: [{ ...member, short: { starts: true, dice: [{ sides: 8 }] } }] }],
    [null],
  ])('is nothing in %j', (raw) => {
    expect(previewFromJson(raw)).toBeNull();
  });
});

describe('the hit dice of a character', () => {
  const view = {
    characterId: 'c1',
    hitPoints: { current: 5, max: 12 },
    dice: [
      { sides: 8, total: 3, left: 2, roll: '1d8+2' },
      { sides: 10, total: 5, left: 0, roll: null },
    ],
    open: true,
  };

  test('are read, and what the answer says besides is ignored', () => {
    expect(hitDiceFromJson({ day: 4, short: { ...view, more: 1 } })).toStrictEqual({ short: view });
  });

  test('are none when the answer says none, whether it leaves them out or not', () => {
    expect(hitDiceFromJson({ day: 4 })).toStrictEqual({ short: null });
  });

  test.each([
    [{ day: 4, short: 3 }],
    [{ day: 4, short: { ...view, open: 'yes' } }],
    [{ day: 4, short: { ...view, hitPoints: { current: 5 } } }],
    [{ day: 4, short: { ...view, dice: [{ sides: 8, total: 3, left: 2 }] } }],
    [{ day: 4, short: { ...view, dice: [{ sides: 8, total: 3, left: 2, roll: 4 }] } }],
    [null],
  ])('are nothing in %j', (raw) => {
    expect(hitDiceFromJson(raw)).toBeNull();
  });
});

describe('a die that was spent', () => {
  test('says what it healed, if it says', () => {
    expect(spentFromJson({ healed: 6 })).toStrictEqual({ healed: 6 });
    expect(spentFromJson({ healed: 0 })).toStrictEqual({ healed: 0 });
    expect(spentFromJson({ replayed: true })).toStrictEqual({ healed: null });
  });

  test.each([[{ healed: 'a lot' }], [{ healed: 1.5 }], [null], ['6']])(
    'is nothing in %j',
    (raw) => {
      expect(spentFromJson(raw)).toBeNull();
    },
  );
});
