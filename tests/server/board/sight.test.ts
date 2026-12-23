import { describe, expect, test } from 'vitest';
import type { BoardToken } from '../../../src/domain/board/BoardToken';
import type { GridMap, Light } from '../../../src/domain/board/GridMap';
import { srdVision } from '../../../src/domain/mechanics/srd/srdVision';
import { cellsSeenNow, observe } from '../../../src/server/board/sight';
import { openMap, withEdge } from '../../domain/board/moveFixtures';
import { boardToken, FOE, T1, T2 } from './boardFixtures';

const NEUTRAL = 'a0000000-0000-4000-8000-0000000000a1';
const SCENERY = 'a0000000-0000-4000-8000-0000000000a2';

const torch = (tokenId: string | null, x = 0, brightFeet = 10): Light => ({
  id: `torch-${tokenId ?? 'fixed'}`,
  x,
  y: 0,
  brightFeet,
  dimFeet: 0,
  color: '#ffffff',
  flicker: 'none',
  tokenId,
});

/** A corridor of 16 cells in which Ana carries a torch that lights two cells around her. */
const corridor = (overrides: Partial<GridMap> = {}): GridMap => ({
  ...openMap(16, 1),
  lights: [torch(T1)],
  ...overrides,
});

const at = (x: number, overrides: Partial<BoardToken>): BoardToken =>
  boardToken({ x, y: 0, ownerId: null, ...overrides });

const bytesOf = (tokens: BoardToken[], map = corridor()) =>
  Array.from(observe(map, tokens, srdVision).sight.explored.bits);

describe('what the party explores', () => {
  test('the cells its torch reaches, from where the token stands', () => {
    expect(bytesOf([at(2, { id: T1, side: 'party' })])).toStrictEqual([0b00011111, 0]);
    expect(bytesOf([at(13, { id: T1, side: 'party' })])).toStrictEqual([0, 0b11111000]);
  });

  test('a token that is not of the party never looks, whatever light it stands in', () => {
    const tokens = [
      at(1, { id: T1, side: 'party' }),
      at(12, { id: FOE, side: 'foe' }),
      at(12, { id: NEUTRAL, side: 'neutral' }),
      at(12, { id: SCENERY, side: 'ambient' }),
    ];
    const map = corridor({ lights: [torch(T1), torch(null, 12)] });
    const wall = withEdge(map, { x: 7, y: 0 }, { x: 8, y: 0 }, { kind: 'wall' });
    expect(bytesOf(tokens, wall)).toStrictEqual([0b00001111, 0]);
  });
});

describe('a map with an ambient light', () => {
  const alone = (ambientLight: GridMap['ambientLight']) =>
    bytesOf([at(2, { id: T1, side: 'party' })], { ...corridor({ lights: [] }), ambientLight });

  test('explores only the two cells around the party in the dark without lights', () => {
    expect(alone('dark')).toStrictEqual([0b00011111, 0]);
  });
});

describe('a party that sees in the dark', () => {
  const dark = { ...corridor({ lights: [] }), ambientLight: 'dark' as const };
  const looks = (darkvisionFeet: number, foeAt: number) =>
    observe(
      dark,
      [at(0, { id: T1, side: 'party', darkvisionFeet }), at(foeAt, { id: FOE, side: 'foe' })],
      srdVision,
    ).sight;

  test('sees a foe as far as its darkvision reaches, and not beyond', () => {
    expect(looks(60, 12).seen).toStrictEqual([FOE]);
    expect(looks(60, 13).seen).toStrictEqual([]);
  });
});

describe('a copy of a token of the party', () => {
  const dark = { ...corridor({ lights: [] }), ambientLight: 'dark' as const };

  test('looks at nothing: a foe only it could see stays unseen', () => {
    const tokens = [
      at(0, { id: T1, side: 'party', darkvisionFeet: 0 }),
      at(2, { id: T2, side: 'party', darkvisionFeet: 60, copyOf: T1 }),
      at(4, { id: FOE, side: 'foe' }),
    ];
    expect(observe(dark, tokens, srdVision).sight.seen).toStrictEqual([]);
  });
});

describe('who the party sees', () => {
  const party = at(1, { id: T1, side: 'party' });

  test('a foe or a neutral in the light of the party is seen, and the one outside it is not', () => {
    const tokens = [
      party,
      at(3, { id: FOE, side: 'foe', visibleToParty: false }),
      at(2, { id: NEUTRAL, side: 'neutral', visibleToParty: false }),
      at(9, { id: 'a0000000-0000-4000-8000-0000000000a3', side: 'foe', visibleToParty: true }),
    ];
    const { tokens: after, sight } = observe(corridor(), tokens, srdVision);
    expect(after.map((token) => token.visibleToParty)).toStrictEqual([false, true, true, false]);
    expect(sight.seen).toStrictEqual([FOE, NEUTRAL]);
  });

  test('a hidden foe is still seen by the party: hiding is another matter', () => {
    const tokens = [party, at(3, { id: FOE, side: 'foe', hidden: true })];
    const { tokens: after, sight } = observe(corridor(), tokens, srdVision);
    expect(after[1]?.visibleToParty).toBe(true);
    expect(sight.seen).toStrictEqual([FOE]);
  });
});

describe('the cells the party sees now', () => {
  const seenFrom = (tokens: BoardToken[], map = corridor()) =>
    [...cellsSeenNow(map, tokens, srdVision)].sort((a, b) => a - b);

  test('are those its sight reaches from where its tokens stand, by their number', () => {
    expect(seenFrom([at(2, { id: T1, side: 'party' })])).toStrictEqual([0, 1, 2, 3, 4]);
    expect(seenFrom([at(13, { id: T1, side: 'party' })])).toStrictEqual([11, 12, 13, 14, 15]);
  });
});
