import { describe, expect, test } from 'vitest';
import type { GridMap, Trap, Zone } from '../../../src/domain/board/GridMap';
import type { TrapState } from '../../../src/server/board/ports';
import { createTouch } from '../../../src/server/board/touchHandler';
import { openMap } from '../../domain/board/moveFixtures';
import { createFakeBoardStore } from '../../fakes/fakeBoardStore';
import { createFakeTraps } from '../../fakes/fakeTrapStates';
import { board, boardToken, T1, visionFor } from './boardFixtures';

const TRAP: Trap = {
  abilityId: 'dex',
  dc: 13,
  damage: '2d6',
  damageTypeId: 'fire',
  halfOnSuccess: true,
  conditionId: null,
  rearms: false,
  burstFeet: 10,
};
const chest: Zone = {
  id: 'cofre',
  kind: 'trap',
  name: ' Cofre ',
  dc: 13,
  skillId: null,
  cells: [1 * 8 + 3],
  trap: TRAP,
};
const lever: Zone = { ...chest, id: 'palanca', kind: 'trigger', cells: [1 * 8 + 1] };

function setup(states: TrapState[] = [], token = {}, zone: Zone = chest, profileId = 'srd-5.2') {
  const hand = boardToken({ id: T1, x: 2, y: 1, ...token });
  const map: GridMap = { ...openMap(8, 8), fog: false, zones: [zone, lever] };
  const store = createFakeBoardStore(board({ tokens: [hand], profileId }, map));
  const traps = createFakeTraps({ states, stepped: [] });
  traps.fake.answer = { ok: true, result: { outcome: 'failure', damage: 7 } };
  const touch = createTouch({ store, visionFor, traps: traps.deps });
  return {
    store,
    traps: traps.fake,
    touch: (x: number, y: number) => touch(store.board, hand, { x, y }),
  };
}

describe('a hand on something of the map', () => {
  test('sets off the trap of that cell, says what it did and leaves the token where it is', async () => {
    const { store, traps, touch } = setup();
    expect(await touch(3, 1)).toStrictEqual({
      ok: true,
      trap: { name: 'Cofre', trap: TRAP, harm: { outcome: 'failure', damage: 7 } },
    });
    expect(traps.effects.map(({ request }) => request)).toMatchObject([
      { kind: 'save', tokenId: T1, burst: { x: 3, y: 1, feet: 10 } },
    ]);
    expect(store.secretWrites).toMatchObject([{ steps: [], trap: { zoneId: 'cofre', count: 1 } }]);
    expect(store.board.tokens[0]).toMatchObject({ x: 2, y: 1 });
  });

  test('is told in the same way that nothing happens, whether there was a trap or not', async () => {
    const spent = {
      zoneId: 'cofre',
      armed: false,
      timesSprung: 1,
      pendingTokenId: null,
      pendingKey: null,
    };
    for (const [states, x] of [
      [[], 2],
      [[], 1],
      [[spent], 3],
    ] as const) {
      const { store, touch } = setup([...states]);
      expect(await touch(x, 1)).toStrictEqual({ ok: true, trap: null });
      expect(store.secretWrites).toStrictEqual([]);
    }
  });

  test('sets nothing off for a creature that nobody sees', async () => {
    const { touch } = setup([], { side: 'foe', ownerId: null, hidden: true });
    expect(await touch(3, 1)).toStrictEqual({ ok: true, trap: null });
  });

  test('says only its name when the map leaves what it does to the game master', async () => {
    const mute = { ...chest, trap: { ...TRAP, damage: null, damageTypeId: null } };
    expect(await setup([], {}, mute).touch(3, 1)).toStrictEqual({
      ok: true,
      trap: { name: 'Cofre', trap: mute.trap },
    });
  });

  test('reaches the cells around the token and no further, whatever its size', async () => {
    expect(await setup([], { x: 1 }).touch(3, 1)).toStrictEqual({
      ok: false,
      error: 'out_of_reach',
    });
    expect(await setup([], { x: 1, size: 2 }).touch(3, 1)).toMatchObject({
      trap: { name: 'Cofre' },
    });
  });

  test('is refused when the board has moved on or its rules are not known', async () => {
    const late = setup();
    const loaded = late.store.board;
    late.store.board = { ...loaded, version: loaded.version + 1 };
    const touch = createTouch({ store: late.store, visionFor, traps: createFakeTraps().deps });
    expect(await touch(loaded, loaded.tokens[0] as never, { x: 3, y: 1 })).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
    expect(await setup([], {}, chest, 'other').touch(3, 1)).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });
});
