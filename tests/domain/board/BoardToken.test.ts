import { describe, expect, test } from 'vitest';
import {
  allegianceOf,
  isMonsterId,
  isShownToPlayers,
  mayBeVoiced,
  shownToPlayers,
  toMapToken,
} from '../../../src/domain/board/BoardToken';
import { boardToken } from '../../server/board/boardFixtures';

describe('isShownToPlayers', () => {
  test.each([
    ['party', false, false, true],
    ['party', true, false, true],
    ['party', false, true, true],
    ['ambient', false, false, true],
    ['ambient', false, true, false],
    ['ambient', true, true, false],
    ['foe', false, false, false],
    ['foe', true, false, true],
    ['foe', true, true, false],
    ['foe', false, true, false],
    ['neutral', false, false, false],
    ['neutral', true, false, true],
    ['neutral', true, true, false],
  ] as const)('%s, seen %s, hidden %s: %s', (side, visibleToParty, hidden, shown) => {
    expect(isShownToPlayers(boardToken({ side, visibleToParty, hidden }))).toBe(shown);
  });
});

describe('mayBeVoiced', () => {
  test.each([
    ['party', true, false, null, false],
    ['foe', true, false, null, true],
    ['foe', false, false, null, false],
    ['foe', true, true, null, false],
    ['neutral', true, false, null, true],
    ['ambient', false, false, null, false],
    ['ambient', true, false, null, true],
    ['foe', true, false, true, true],
    ['foe', true, false, false, false],
    ['neutral', true, false, false, false],
    ['party', true, false, true, false],
    ['foe', false, false, true, false],
    ['foe', true, true, true, false],
  ] as const)(
    '%s, seen %s, hidden %s, speaks %j: %s',
    (side, visibleToParty, hidden, speaks, voiced) => {
      expect(mayBeVoiced(boardToken({ side, visibleToParty, hidden }), speaks)).toBe(voiced);
    },
  );
});

describe('shownToPlayers', () => {
  describe('bars', () => {
    const fuerza = { name: 'Fuerza', current: 4, max: 10, extra: 5, shown: true };
    const magia = { name: 'Magia', current: 1, max: 3, extra: 0, shown: false };
    const token = boardToken({ ownerId: 'u1', bars: [fuerza, magia, null] });

    test('the person who carries the token is told all of them', () => {
      expect(shownToPlayers(token, 'u1').bars).toEqual([fuerza, magia, null]);
    });

    test('anyone else is told only those shown to the table', () => {
      expect(shownToPlayers(token, 'u2').bars).toEqual([fuerza, null, null]);
    });

    test('a viewer that is no person is told only those shown, even when the token has no owner', () => {
      expect(shownToPlayers(token, null).bars).toEqual([fuerza, null, null]);
      expect(shownToPlayers({ ...token, ownerId: null }, null).bars).toEqual([fuerza, null, null]);
    });
  });

  describe('conditions and death saves', () => {
    const saves = { successes: 1, failures: 2, stable: false };
    const worn = { conditions: ['prone', 'poisoned'], exhaustion: 2, deathSaves: saves };

    test('the conditions and the exhaustion are told as they are, of any side', () => {
      for (const side of ['party', 'foe', 'neutral', 'ambient'] as const) {
        expect(shownToPlayers(boardToken({ side, ...worn }), null)).toMatchObject({
          conditions: ['prone', 'poisoned'],
          exhaustion: 2,
        });
      }
    });

    test('a disguised token shows neither its conditions nor its exhaustion', () => {
      const disguised = boardToken({
        side: 'foe',
        ...worn,
        cover: { label: 'Mercader', side: 'neutral' },
      });
      expect(shownToPlayers(disguised, null)).toMatchObject({ conditions: [], exhaustion: 0 });
      expect(disguised).toMatchObject({ conditions: ['prone', 'poisoned'], exhaustion: 2 });
    });

    test('the death saves are told for the party', () => {
      expect(shownToPlayers(boardToken({ side: 'party', ...worn }), null).deathSaves).toStrictEqual(
        saves,
      );
    });

    test.each(['foe', 'neutral', 'ambient'] as const)(
      'the death saves are not told of a %s',
      (side) => {
        expect(shownToPlayers(boardToken({ side, ...worn }), null).deathSaves).toStrictEqual({
          successes: 0,
          failures: 0,
          stable: false,
        });
      },
    );
  });

  describe('portrait', () => {
    test('is told as it is', () => {
      expect(shownToPlayers(boardToken({ portraitAssetId: 'asset-1' }), null).portraitAssetId).toBe(
        'asset-1',
      );
    });

    test('is not told of a disguised token, whose portrait would give it away', () => {
      const disguised = boardToken({
        portraitAssetId: 'asset-1',
        cover: { label: 'Mercader', side: 'neutral' },
      });
      expect(shownToPlayers(disguised, null).portraitAssetId).toBeNull();
    });

    test('is none for a token that has none', () => {
      expect(shownToPlayers(boardToken(), null).portraitAssetId).toBeNull();
    });
  });

  test('tells the border colour as it is', () => {
    expect(shownToPlayers(boardToken({ borderColor: '#12ab9f' }), null).borderColor).toBe(
      '#12ab9f',
    );
  });

  test('never tells what creature a token is: a disguise would give it away', () => {
    expect(shownToPlayers(boardToken({ monsterId: 'giant-spider' }), null).monsterId).toBeNull();
  });

  describe('hit points', () => {
    test('the party is told the numbers and no state', () => {
      const shown = shownToPlayers(
        boardToken({ side: 'party', hpCurrent: 3, hpMax: 12, hpState: 'bloodied' }),
        null,
      );
      expect(shown).toMatchObject({ hpCurrent: 3, hpMax: 12, hpState: null });
    });

    test.each(['foe', 'neutral', 'ambient'] as const)(
      'a %s is told only its state, never the numbers',
      (side) => {
        const shown = shownToPlayers(boardToken({ side, hpCurrent: 3, hpMax: 12 }), null);
        expect(shown).toMatchObject({ hpCurrent: null, hpMax: null, hpState: 'bloodied' });
      },
    );

    test.each([
      [12, 12, 'unhurt'],
      [7, 12, 'hurt'],
      [6, 12, 'bloodied'],
      [0, 12, 'down'],
    ] as const)('a foe at %i of %i is %s', (hpCurrent, hpMax, state) => {
      expect(shownToPlayers(boardToken({ side: 'foe', hpCurrent, hpMax }), null).hpState).toBe(
        state,
      );
    });

    test('a token with none is told none, and a half-known one as well', () => {
      expect(shownToPlayers(boardToken({ side: 'foe' }), null)).toMatchObject({
        hpCurrent: null,
        hpMax: null,
        hpState: null,
      });
      expect(shownToPlayers(boardToken({ side: 'foe', hpCurrent: 3 }), null).hpState).toBeNull();
      expect(shownToPlayers(boardToken({ side: 'foe', hpMax: 3 }), null).hpState).toBeNull();
      expect(shownToPlayers(boardToken({ side: 'party' }), null)).toMatchObject({
        hpCurrent: null,
        hpMax: null,
        hpState: null,
      });
    });

    test('a foe in disguise as a neutral is still told only a state', () => {
      const shown = shownToPlayers(
        boardToken({
          side: 'foe',
          cover: { label: 'Posadero', side: 'neutral' },
          hpCurrent: 5,
          hpMax: 5,
        }),
        null,
      );
      expect(shown).toMatchObject({ side: 'neutral', hpCurrent: null, hpState: 'unhurt' });
    });
  });
});

describe('isMonsterId', () => {
  test.each([
    ['giant-spider', true],
    ['goblin', true],
    ['t-rex-2', true],
    ['a'.repeat(60), true],
    ['a'.repeat(61), false],
    ['', false],
    ['Giant-Spider', false],
    ['giant spider', false],
    ['giant_spider', false],
    ['-spider', false],
    ['spider-', false],
    ['giant--spider', false],
    ['giant-spider\n', false],
    [null, false],
    [7, false],
  ] as const)('%j: %s', (value, ok) => {
    expect(isMonsterId(value)).toBe(ok);
  });
});

describe('allegianceOf', () => {
  test('only a foe is a foe', () => {
    expect(allegianceOf('foe')).toBe('foe');
    expect(allegianceOf('party')).toBe('party');
    expect(allegianceOf('neutral')).toBe('party');
    expect(allegianceOf('ambient')).toBe('party');
  });
});

describe('toMapToken', () => {
  test('carries what the movement rules read', () => {
    expect(
      toMapToken(
        boardToken({
          id: 'a',
          side: 'foe',
          x: 3,
          y: 4,
          size: 2,
          category: 'large',
          label: 'Ogro',
          hidden: true,
          ownerId: null,
        }),
      ),
    ).toEqual({
      id: 'a',
      x: 3,
      y: 4,
      size: 2,
      category: 'large',
      label: 'Ogro',
      kind: 'monster',
      side: 'foe',
      hidden: true,
      monsterId: null,
      ownerId: null,
      borderColor: null,
      portraitAssetId: null,
    });
  });

  test('carries the border colour and the portrait it is drawn with', () => {
    expect(
      toMapToken(boardToken({ borderColor: '#12ab9f', portraitAssetId: 'asset-1' })),
    ).toMatchObject({ borderColor: '#12ab9f', portraitAssetId: 'asset-1' });
  });

  test.each([
    ['party', 'player'],
    ['foe', 'monster'],
    ['neutral', 'npc'],
    ['ambient', 'npc'],
  ] as const)('a %s token is a %s', (side, kind) => {
    expect(toMapToken(boardToken({ side })).kind).toBe(kind);
  });
});
