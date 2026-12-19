import { describe, expect, test } from 'vitest';
import type { AmbientScript } from '../../../src/domain/ambient/AmbientScript';
import type { WalkMemory, WalkPlan } from '../../../src/domain/ambient/planWalks';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { srdVision } from '../../../src/domain/mechanics/srd/srdVision';
import { seededRng } from '../../../src/domain/shared/seededRng';
import { seedOf } from '../../../src/domain/shared/seedOf';
import { createAmbientWalk, createBoardWalker } from '../../../src/server/board/ambientWalk';
import type { Sight, WalkStore, WriteResult } from '../../../src/server/board/ports';
import { openMap } from '../../domain/board/moveFixtures';
import { createFakeBoardStore } from '../../fakes/fakeBoardStore';
import { board, boardToken, T1 } from './boardFixtures';

const SCARED: AmbientScript = {
  id: 'scared',
  name: 'Vecina',
  description: 'Una vecina asustadiza.',
  category: 'ciudad',
  size: 'medium',
  behaviour: { kind: 'idle' },
  lines: ['a', 'b', 'c'],
  reaction: 'flee',
};
const WANDERER: AmbientScript = {
  ...SCARED,
  id: 'wanderer',
  behaviour: { kind: 'wander', radius: 2 },
  reaction: 'ignore',
};
const NEIGHBOUR = 'a0000000-0000-4000-8000-0000000000a1';

const party = () => boardToken({ id: T1, x: 1, y: 1, darkvisionFeet: 20 });

const neighbour = (script: string, x: number, y: number) =>
  boardToken({
    id: NEIGHBOUR,
    side: 'ambient',
    ownerId: null,
    x,
    y,
    label: 'Vecina',
    ambientScript: script,
    visibleToParty: true,
  });

function setup(
  over: {
    memories?: WalkMemory[];
    written?: WriteResult;
    scripts?: AmbientScript[];
    noMovement?: boolean;
    noVision?: boolean;
  } = {},
) {
  const store = createFakeBoardStore(
    board(
      {
        map: openMap(12, 12),
        tokens: [party(), neighbour('scared', 5, 1)],
      },
      undefined,
    ),
  );
  const asked: string[] = [];
  const writes: {
    boardId: string;
    version: number;
    walk: WalkPlan;
    sight: Sight;
    again: boolean;
  }[] = [];
  const walks: WalkStore = {
    async memories(boardId) {
      asked.push(boardId);
      return over.memories ?? [];
    },
    async apply(boardId, version, walk, sight, again) {
      writes.push({ boardId, version, walk, sight, again });
      return over.written ?? { ok: true, version: version + 1 };
    },
    async setRoute() {
      return { ok: true };
    },
  };
  const deps = {
    walks,
    scripts: over.scripts ?? [SCARED, WANDERER],
    movementFor: (profileId: string) =>
      profileId === 'srd-5.2' && !over.noMovement ? srdMovement : null,
    visionFor: (profileId: string) =>
      profileId === 'srd-5.2' && !over.noVision ? srdVision : null,
  };
  const walk = createAmbientWalk({ boards: store, ...deps });
  const walker = createBoardWalker(deps);
  return { walk, walker, store, asked, writes };
}

describe('walking the townsfolk of a board', () => {
  test('writes the plan of the rule with what the party sees once they have moved', async () => {
    const { walk, store, asked, writes } = setup();
    await walk(store.board.id);
    expect(asked).toStrictEqual([store.board.id]);
    expect(writes).toHaveLength(1);
    const [write] = writes;
    expect(write?.boardId).toBe(store.board.id);
    expect(write?.version).toBe(store.board.version);
    expect(write?.walk.moves).toHaveLength(1);
    expect(write?.walk.moves[0]?.tokenId).toBe(NEIGHBOUR);
    expect(write?.sight.seen).toStrictEqual([]);
    expect(write?.again).toBe(false);
  });

  test.each([true, false])(
    'the walker of a loaded board walks again when asked: %s',
    async (again) => {
      const { walker, store, writes } = setup();
      expect(await walker(store.board, again)).toStrictEqual({
        ok: true,
        version: store.board.version + 1,
      });
      expect(writes.map((write) => write.again)).toStrictEqual([again]);
    },
  );

  test('the walker answers a refused write as it is, and throws for a profile it does not know', async () => {
    const { walker, store } = setup({ written: { ok: false, error: 'stale' } });
    expect(await walker(store.board, true)).toStrictEqual({ ok: false, error: 'stale' });
    await expect(walker({ ...store.board, profileId: 'unknown' }, true)).rejects.toThrow(
      'rule profile unknown',
    );
  });

  test('writes even when nobody walks, so that the board moves its version all the same', async () => {
    const { walk, store, writes } = setup({ scripts: [] });
    await walk(store.board.id);
    expect(writes.map(({ walk: plan }) => plan)).toStrictEqual([{ moves: [], places: [] }]);
    expect(writes[0]?.sight.seen).toStrictEqual([NEIGHBOUR]);
  });

  test('gives the rule what each wanderer remembers', async () => {
    const home = { x: 9, y: 9 };
    const { walk, store, writes } = setup({
      memories: [{ tokenId: NEIGHBOUR, home, last: { x: 5, y: 1 }, route: null, leg: 0 }],
    });
    store.board.tokens = [party(), neighbour('wanderer', 5, 1)];
    await walk(store.board.id);
    for (const place of writes[0]?.walk.places ?? []) expect(place.home).toStrictEqual(home);
    expect(writes[0]?.walk.moves.every(({ to }) => to.x >= 5)).toBe(true);
  });

  test('seeds the dice with the version of the board it read', async () => {
    const rests = (version: number) =>
      seededRng(seedOf(`${NEIGHBOUR}:${version}`)).nextInt(0, 1) === 0;
    const versions = Array.from({ length: 40 }, (_, index) => index + 1);
    const resting = versions.find(rests) as number;
    const walking = versions.find((version) => !rests(version)) as number;
    const movesAt = async (version: number) => {
      const { walk, store, writes } = setup();
      store.board.tokens = [party(), neighbour('wanderer', 5, 1)];
      store.board.version = version;
      await walk(store.board.id);
      return writes[0]?.walk.moves.length;
    };
    expect(await movesAt(resting)).toBe(0);
    expect(await movesAt(walking)).toBe(1);
  });

  test('leaves alone a board that is not there', async () => {
    const { walk, asked, writes } = setup();
    await walk('b0000000-0000-4000-8000-0000000000ff');
    expect(asked).toStrictEqual([]);
    expect(writes).toStrictEqual([]);
  });

  test.each([
    ['a profile whose rules it does not know', {}, 'unknown'],
    ['one it knows no movement for', { noMovement: true }, 'srd-5.2'],
    ['one it knows no sight for', { noVision: true }, 'srd-5.2'],
  ])('throws, and writes nothing, for %s', async (_, missing, profileId) => {
    const { walk, store, writes } = setup(missing);
    store.board.profileId = profileId;
    await expect(walk(store.board.id)).rejects.toThrow('rule profile unknown');
    expect(writes).toStrictEqual([]);
  });

  test('throws when the write fails', async () => {
    const { walk, store } = setup({ written: { ok: false, error: 'stale' } });
    await expect(walk(store.board.id)).rejects.toThrow('walk not written: stale');
  });
});
