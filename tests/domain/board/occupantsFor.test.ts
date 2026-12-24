import { expect, test } from 'vitest';
import type { BoardToken } from '../../../src/domain/board/BoardToken';
import { occupantsFor } from '../../../src/domain/board/occupantsFor';
import { boardToken } from '../../server/board/boardFixtures';

const foe = (over: Partial<BoardToken> = {}) =>
  boardToken({ id: 'orc', side: 'foe', ownerId: null, hpCurrent: 5, hpMax: 5, ...over });

test.each<[string, BoardToken, 'party' | 'foe', 'party' | 'foe']>([
  ['a foe on its feet', foe(), 'party', 'foe'],
  ['a foe that is down', foe({ hpCurrent: 0 }), 'party', 'party'],
  [
    'a foe the players are only told is down',
    foe({ hpCurrent: null, hpMax: null, hpState: 'down' }),
    'party',
    'party',
  ],
  [
    'a foe the players are only told is hurt',
    foe({ hpCurrent: null, hpMax: null, hpState: 'bloodied' }),
    'party',
    'foe',
  ],
  ['a creature of no side', foe({ side: 'neutral' }), 'party', 'party'],
  ['a dying character', foe({ side: 'party', characterId: 'aria', hpCurrent: 0 }), 'foe', 'foe'],
  ['a character on its feet', foe({ side: 'party', characterId: 'aria' }), 'foe', 'party'],
])('%s is in the way as its side says, unless it has fallen', (_, token, mover, side) => {
  expect(occupantsFor([token], mover)).toStrictEqual(new Map([['orc', side]]));
});
