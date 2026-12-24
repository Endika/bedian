import { describe, expect, test } from 'vitest';
import type { AmbientScript } from '../../../src/domain/ambient/AmbientScript';
import type { WalkMemory, WalkPlan } from '../../../src/domain/ambient/planWalks';
import type { Townsperson } from '../../../src/domain/ambient/Town';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { srdVision } from '../../../src/domain/mechanics/srd/srdVision';
import { createAmbientWalk, createBoardWalker } from '../../../src/server/board/ambientWalk';
import type { Sight, WalkStore, WriteResult } from '../../../src/server/board/ports';
import { ODO } from '../../domain/ambient/townFixtures';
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
    townsfolk?: Townsperson[];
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
    townsfolk: { ofCampaign: async () => over.townsfolk ?? [] },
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
  test('somebody of a place walks as they were written', async () => {
    const strolling = setup({ townsfolk: [ODO] });
    strolling.store.board.tokens = [neighbour(ODO.id, 5, 1)];
    await strolling.walk(strolling.store.board.id);
    expect(strolling.writes[0]?.walk.places).toMatchObject([{ tokenId: NEIGHBOUR }]);
    const staying = setup({ townsfolk: [{ ...ODO, moves: 'stay' }] });
    staying.store.board.tokens = [neighbour(ODO.id, 5, 1)];
    await staying.walk(staying.store.board.id);
    expect(staying.writes[0]?.walk).toStrictEqual({ moves: [], places: [] });
  });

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

  test('leaves alone a board that is not there', async () => {
    const { walk, asked, writes } = setup();
    await walk('b0000000-0000-4000-8000-0000000000ff');
    expect(asked).toStrictEqual([]);
    expect(writes).toStrictEqual([]);
  });

  test.each([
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
