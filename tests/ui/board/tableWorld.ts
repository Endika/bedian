import type {
  BoardFailure,
  BoardGateway,
  BoardResult,
  BoardSummary,
  ViewAnswer,
  ViewRequest,
} from '../../../src/application/board/BoardGateway';
import type { GridMap } from '../../../src/domain/board/GridMap';
import { openMap } from '../../domain/board/moveFixtures';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeBoard, type FakeBoard } from '../../fakes/fakeBoard';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';
import { board, boardToken } from '../../server/board/boardFixtures';

export const USER = 'user-ana@example.com';

export type TableBoardSpec = { id: string; name: string; map?: GridMap };

/** A board that the party stands on: the person's own token at (1, 1) and a foe in plain sight. */
function loaded(spec: TableBoardSpec, campaignId: string) {
  return board(
    {
      id: spec.id,
      campaignId,
      tokens: [
        boardToken({
          id: 'a0000000-0000-4000-8000-0000000000a1',
          ownerId: USER,
          x: 1,
          y: 1,
          label: 'Aldara',
        }),
        boardToken({
          id: 'a0000000-0000-4000-8000-0000000000f1',
          side: 'foe',
          ownerId: null,
          x: 4,
          y: 4,
          label: 'Orco',
          visibleToParty: true,
        }),
      ],
    },
    spec.map ?? { ...openMap(8, 8), fog: false },
  );
}

export type Pending = { request: ViewRequest; settle(result: BoardResult<ViewAnswer>): void };

export type TableWorld = {
  gateway: BoardGateway & {
    views: ViewRequest[];
    lists: number;
    /** The next lists and views fail like this, until it is cleared with null. */
    failList(failure: BoardFailure | null): void;
    failViews(failure: BoardFailure | null): void;
    /** From now on views wait for the test to settle them. */
    holdViews(): Pending[];
    setBoards(boards: BoardSummary[]): void;
  };
  fakes: Map<string, FakeBoard>;
  campaignId: string;
  auth: ReturnType<typeof createFakeAuth>;
  campaignStore: ReturnType<typeof createFakeCampaignStore>;
};

/**
 * A table of a campaign where `USER` is the gm or a player, with the boards given: each one is a fake
 * board, answered by the same handlers the function runs, and a few switches for what goes wrong.
 */
export async function tableWorld(
  role: 'gm' | 'player',
  specs: TableBoardSpec[],
): Promise<TableWorld> {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  const campaignStore = createFakeCampaignStore();
  const campaignId =
    role === 'gm'
      ? campaignStore.seedCampaign(USER, 'La mina')
      : campaignStore.withPlayer('owner', USER);
  const fakes = new Map<string, FakeBoard>();
  for (const spec of specs) {
    const fake = createFakeBoard(loaded(spec, campaignId));
    fake.store.setRole(USER, role);
    fakes.set(spec.id, fake);
  }
  let listed: BoardSummary[] = specs.map((spec, index) => ({
    id: spec.id,
    name: spec.name,
    version: 7,
    createdAt: `2026-12-1${index}T10:00:00.000Z`,
  }));
  let listFailure: BoardFailure | null = null;
  let viewFailure: BoardFailure | null = null;
  let held: Pending[] | null = null;
  const views: ViewRequest[] = [];
  const gateway: TableWorld['gateway'] = {
    views,
    lists: 0,
    failList: (failure) => {
      listFailure = failure;
    },
    failViews: (failure) => {
      viewFailure = failure;
    },
    holdViews() {
      held = [];
      return held;
    },
    setBoards: (boards) => {
      listed = boards;
    },
    async listBoards() {
      gateway.lists += 1;
      return listFailure ?? { ok: true, value: listed };
    },
    async viewAs(request) {
      views.push(request);
      if (viewFailure) return viewFailure;
      const answer = (fakes.get(request.boardId) as FakeBoard).as(USER).viewAs(request);
      if (!held) return answer;
      const waiting = held;
      return new Promise((resolve) => {
        waiting.push({ request, settle: resolve });
      });
    },
    move: (request) => (fakes.get(request.boardId) as FakeBoard).as(USER).move(request),
    door: (request) => (fakes.get(request.boardId) as FakeBoard).as(USER).door(request),
    place: (request) => (fakes.get(request.boardId) as FakeBoard).as(USER).place(request),
    remove: (request) => (fakes.get(request.boardId) as FakeBoard).as(USER).remove(request),
    patch: (request) => (fakes.get(request.boardId) as FakeBoard).as(USER).patch(request),
    create: (request) => [...fakes.values()][0]?.as(USER).create(request) as never,
  };
  return { gateway, fakes, campaignId, auth, campaignStore };
}
