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

  test('the sight of every token of the party is pooled', () => {
    const tokens = [at(1, { id: T1, side: 'party' }), at(14, { id: T2, side: 'party' })];
    const map = corridor({ lights: [torch(T1), torch(T2)] });
    expect(bytesOf(tokens, map)).toStrictEqual([0b00001111, 0b11110000]);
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

  test('a map without fog explores what is lit and nothing else', () => {
    const tokens = [at(1, { id: T1, side: 'party' })];
    expect(bytesOf(tokens, corridor({ fog: false }))).toStrictEqual([0b00001111, 0]);
  });

  test('a party that is not on the map explores nothing', () => {
    expect(bytesOf([at(2, { id: FOE, side: 'foe' })])).toStrictEqual([0, 0]);
  });

  test('is the size of the map', () => {
    const { explored } = observe(corridor(), [at(2, { id: T1, side: 'party' })], srdVision).sight;
    expect([explored.width, explored.height]).toStrictEqual([16, 1]);
  });
});

describe('a map with an ambient light', () => {
  const alone = (ambientLight: GridMap['ambientLight']) =>
    bytesOf([at(2, { id: T1, side: 'party' })], { ...corridor({ lights: [] }), ambientLight });

  test('explores only the two cells around the party in the dark without lights', () => {
    expect(alone('dark')).toStrictEqual([0b00011111, 0]);
  });

  test('explores all that is in line of sight in dim or bright light, lamps or not', () => {
    expect(alone('dim')).toStrictEqual([0xff, 0xff]);
    expect(alone('bright')).toStrictEqual([0xff, 0xff]);
  });

  test('sees a foe far away in dim light, and not behind a wall', () => {
    const tokens = [at(0, { id: T1, side: 'party' }), at(14, { id: FOE, side: 'foe' })];
    const dim = { ...corridor({ lights: [] }), ambientLight: 'dim' as const };
    expect(observe(dim, tokens, srdVision).sight.seen).toStrictEqual([FOE]);
    const walled = withEdge(dim, { x: 5, y: 0 }, { x: 6, y: 0 }, { kind: 'wall' });
    expect(observe(walled, tokens, srdVision).sight.seen).toStrictEqual([]);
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

  test('explores the cells it sees, where one without darkvision explores only those next to it', () => {
    expect(Array.from(looks(60, 15).explored.bits)).toStrictEqual([0b11111111, 0b00011111]);
    expect(Array.from(looks(0, 15).explored.bits)).toStrictEqual([0b00000111, 0]);
  });

  test('sees in the dark with none no farther than near sight reaches', () => {
    expect(looks(0, 2).seen).toStrictEqual([FOE]);
    expect(looks(0, 3).seen).toStrictEqual([]);
  });

  test('the darkvision of a token that is not of the party looks at nothing', () => {
    const tokens = [
      at(0, { id: T1, side: 'foe', darkvisionFeet: 60 }),
      at(2, { id: FOE, side: 'neutral' }),
    ];
    expect(observe(dark, tokens, srdVision).sight.seen).toStrictEqual([]);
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

  test('a townsperson in the light of the party is seen, and one outside it, or one without a script, is not worked out', () => {
    const tokens = [
      party,
      at(3, { id: FOE, side: 'ambient', ambientScript: 'guard', visibleToParty: false }),
      at(9, { id: NEUTRAL, side: 'ambient', ambientScript: 'guard', visibleToParty: true }),
      at(2, { id: SCENERY, side: 'ambient', ambientScript: null, visibleToParty: false }),
    ];
    const { tokens: after, sight } = observe(corridor(), tokens, srdVision);
    expect(after.map((token) => token.visibleToParty)).toStrictEqual([false, true, false, false]);
    expect(sight.seen).toStrictEqual([FOE]);
  });

  test('the party and the scenery keep the flag they had, in light or not', () => {
    const tokens = [
      { ...party, visibleToParty: true },
      at(14, { id: SCENERY, side: 'ambient', visibleToParty: true }),
      at(2, { id: T2, side: 'ambient', visibleToParty: false }),
    ];
    const { tokens: after, sight } = observe(corridor(), tokens, srdVision);
    expect(after.map((token) => token.visibleToParty)).toStrictEqual([true, true, false]);
    expect(sight.seen).toStrictEqual([]);
  });

  test('a hidden foe is still seen by the party: hiding is another matter', () => {
    const tokens = [party, at(3, { id: FOE, side: 'foe', hidden: true })];
    const { tokens: after, sight } = observe(corridor(), tokens, srdVision);
    expect(after[1]?.visibleToParty).toBe(true);
    expect(sight.seen).toStrictEqual([FOE]);
  });

  test('a wall hides what is behind it, and without fog everything is seen', () => {
    const tokens = [party, at(3, { id: FOE, side: 'foe' })];
    const walled = withEdge(corridor(), { x: 1, y: 0 }, { x: 2, y: 0 }, { kind: 'wall' });
    expect(observe(walled, tokens, srdVision).sight.seen).toStrictEqual([]);
    expect(observe({ ...walled, fog: false }, tokens, srdVision).sight.seen).toStrictEqual([FOE]);
  });

  test('does not change the tokens it is given', () => {
    const tokens = [party, at(3, { id: FOE, side: 'foe', visibleToParty: false })];
    observe(corridor(), tokens, srdVision);
    expect(tokens[1]?.visibleToParty).toBe(false);
  });
});

describe('the cells the party sees now', () => {
  const seenFrom = (tokens: BoardToken[], map = corridor()) =>
    [...cellsSeenNow(map, tokens, srdVision)].sort((a, b) => a - b);

  test('are those its sight reaches from where its tokens stand, by their number', () => {
    expect(seenFrom([at(2, { id: T1, side: 'party' })])).toStrictEqual([0, 1, 2, 3, 4]);
    expect(seenFrom([at(13, { id: T1, side: 'party' })])).toStrictEqual([11, 12, 13, 14, 15]);
  });

  test('are only what it makes out now, not what it remembered', () => {
    const map = corridor();
    const first = observe(map, [at(2, { id: T1, side: 'party' })], srdVision).sight.explored;
    expect(first.bits[0]).toBe(0b00011111);
    expect(seenFrom([at(13, { id: T1, side: 'party' })], map)).not.toContain(0);
  });

  test('stop at a wall', () => {
    const wall = withEdge(corridor(), { x: 2, y: 0 }, { x: 3, y: 0 }, { kind: 'wall' });
    expect(seenFrom([at(2, { id: T1, side: 'party' })], wall)).toStrictEqual([0, 1, 2]);
  });

  test('are every cell of a map with no fog, lit or not', () => {
    const open = corridor({ fog: false });
    expect(seenFrom([at(2, { id: T1, side: 'party' })], open)).toStrictEqual(
      Array.from({ length: 16 }, (_, index) => index),
    );
    expect(seenFrom([], open)).toHaveLength(16);
  });

  test('are numbered as a line of the record numbers them, whatever the width of the map', () => {
    const grid = { ...openMap(5, 3), fog: false };
    expect(seenFrom([], grid)).toStrictEqual([
      0, 1, 2, 3, 4, 60, 61, 62, 63, 64, 120, 121, 122, 123, 124,
    ]);
  });

  test('are none when the party is not on the map', () => {
    expect(seenFrom([at(2, { id: FOE, side: 'foe' })])).toStrictEqual([]);
  });
});
