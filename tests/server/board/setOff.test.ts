import { expect, test } from 'vitest';
import type { GridMap, Trap, Zone } from '../../../src/domain/board/GridMap';
import { createLanded } from '../../../src/server/board/setOff';
import { openMap } from '../../domain/board/moveFixtures';
import { createFakeBoardStore } from '../../fakes/fakeBoardStore';
import { createFakeTraps } from '../../fakes/fakeTrapStates';
import { BOARD, board, boardToken, FOE, visionFor } from './boardFixtures';

const TRAP: Trap = {
  abilityId: 'dex',
  dc: 13,
  damage: '2d6',
  damageTypeId: 'fire',
  halfOnSuccess: true,
  conditionId: null,
  rearms: false,
};
const losa: Zone = {
  id: 'losa',
  kind: 'trap',
  name: 'Losa',
  dc: 13,
  skillId: null,
  cells: [1 * 8 + 3],
  trap: TRAP,
};
const TO = { x: 3, y: 1 };

/** A foe pushed from (2, 1) to (3, 1), where the trap is. */
function pushed(zones = [losa]) {
  const foe = (x: number) =>
    boardToken({ id: FOE, side: 'foe', ownerId: null, x, y: 1, visibleToParty: true });
  const map: GridMap = { ...openMap(8, 8), fog: false, zones };
  const store = createFakeBoardStore(board({ tokens: [foe(3)] }, map));
  const traps = createFakeTraps();
  const landed = createLanded({ store, visionFor, traps: traps.deps });
  const before = board({ tokens: [foe(2)] }, map);
  return { store, traps: traps.fake, land: () => landed(before, FOE, TO) };
}

test('whoever is pushed onto a trap sets it off, and stays where it was sent', async () => {
  const { store, traps, land } = pushed();
  expect(await land()).toStrictEqual({ name: 'Losa', trap: TRAP, harm: {} });
  expect(store.moves).toMatchObject([{ tokenId: FOE, to: TO }]);
  expect(traps.effects).toMatchObject([{ request: { kind: 'save', tokenId: FOE } }]);
});

test('nothing goes off where there is no trap, or was already on it', async () => {
  const { store, land } = pushed([]);
  expect(await land()).toBeNull();
  const wide = pushed([{ ...losa, cells: [1 * 8 + 2, 1 * 8 + 3] }]);
  expect(await wide.land()).toBeNull();
  expect([...store.moves, ...wide.store.moves]).toStrictEqual([]);
});

test('it is tried twice when the board moves meanwhile', async () => {
  const failing = async (times: number) => {
    const w = pushed();
    const { moveToken } = w.store;
    let tries = 0;
    w.store.moveToken = async (...args) => {
      tries += 1;
      return tries > times ? moveToken(...args) : { ok: false, error: 'stale' };
    };
    return { trap: await w.land(), tries };
  };
  expect(await failing(1)).toMatchObject({ trap: { name: 'Losa' }, tries: 2 });
  expect(await failing(2)).toStrictEqual({ trap: null, tries: 2 });
});

test.each([
  ['x', { x: 5 }],
  ['y', { y: 5 }],
])('it is let go when who was pushed is elsewhere by then, in %s', async (_, place) => {
  const { store, traps, land } = pushed();
  Object.assign(store.board.tokens[0] as object, place);
  expect(await land()).toBeNull();
  expect(traps.reads).toBe(0);
});

test('it is let go when the board or the creature is gone', async () => {
  const gone = pushed();
  gone.store.board.tokens.length = 0;
  expect(await gone.land()).toBeNull();
  const lost = pushed();
  lost.store.load = async (id) => (id === BOARD ? null : lost.store.board);
  expect(await lost.land()).toBeNull();
});
