import { act, waitFor } from '@testing-library/preact';
import { expect } from 'vitest';
import type {
  BoardFailure,
  BoardGateway,
  BoardResult,
  BoardSummary,
  SecretsAnswer,
  SecretsRequest,
  ViewAnswer,
  ViewRequest,
} from '../../../src/application/board/BoardGateway';
import type { CampaignSeats } from '../../../src/application/campaign/CampaignSeats';
import type { GridMap } from '../../../src/domain/board/GridMap';
import { openMap } from '../../domain/board/moveFixtures';
import { fighterCharacter } from '../../domain/character/creationFixtures';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeBoard, type FakeBoard } from '../../fakes/fakeBoard';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';
import { createFakeCharacterStore } from '../../fakes/fakeCharacters';
import { createFakeSeatStore } from '../../fakes/fakeSeats';
import { board, boardToken } from '../../server/board/boardFixtures';
// The page of the table takes seconds to load on a busy machine: loaded here, no test waits for it.
import '../../../src/ui/pages/Table';

export const USER = 'user-ana@example.com';

export type TableBoardSpec = {
  id: string;
  name: string;
  map?: GridMap;
  /** The board the group plays on; the first one when none says so. */
  active?: boolean;
  /** The map of the library the board was made from. */
  sourceMapId?: string;
};

/** A board that the party stands on: the person's own token at (1, 1) and a foe in plain sight. */
function loaded(
  spec: TableBoardSpec,
  campaignId: string,
  active: boolean,
  mineCharacterId: string | null,
) {
  return board(
    {
      id: spec.id,
      campaignId,
      active,
      tokens: [
        boardToken({
          id: 'a0000000-0000-4000-8000-0000000000a1',
          ownerId: USER,
          characterId: mineCharacterId,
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

export type PendingSecrets = {
  request: SecretsRequest;
  settle(result: BoardResult<SecretsAnswer>): void;
};

export type TableWorld = {
  gateway: BoardGateway & {
    views: ViewRequest[];
    lists: number;
    /** The next lists and views fail like this, until it is cleared with null. */
    failList(failure: BoardFailure | null): void;
    failViews(failure: BoardFailure | null): void;
    /** Every request of what the map hides, in order. */
    asked: SecretsRequest[];
    /** The next requests of what the map hides fail like this, until it is cleared with null. */
    failSecrets(failure: BoardFailure | null): void;
    /** From now on the answers about what the map hides wait for the test to settle them. */
    holdSecrets(): PendingSecrets[];
    /** From now on views wait for the test to settle them. */
    holdViews(): Pending[];
    /** Replaces what the list answers, whatever the boards are. */
    setBoards(boards: BoardSummary[]): void;
    /** Every request to make a board the active one. */
    activations: string[];
    /** The game master, from elsewhere, makes a board the active one. */
    moveGroup(boardId: string): void;
    /** Every request to delete a board. */
    deletions: string[];
    /** The next requests to delete a board fail like this, until it is cleared with null. */
    failDelete(failure: BoardFailure | null): void;
    /** The board is deleted from elsewhere (another tab, with its notice): the table does not know yet. */
    dropBoard(boardId: string): void;
  };
  fakes: Map<string, FakeBoard>;
  campaignId: string;
  auth: ReturnType<typeof createFakeAuth>;
  campaignStore: ReturnType<typeof createFakeCampaignStore>;
  /** The characters of everyone at the table. */
  characters: ReturnType<typeof createFakeCharacterStore>;
  /** The seats of the table, as the signed in person sees them. */
  seats: CampaignSeats;
  /** Sits a person at the table with a character of that name, as a seat taken through an invitation. */
  seat(userId: string, characterName: string, displayName?: string): Promise<void>;
  /** Casts one more character of that name in the seat the person already has. */
  cast(userId: string, characterName: string): Promise<void>;
};

/**
 * A table of a campaign where `USER` is the gm or a player, with the boards given: each one is a fake
 * board, answered by the same handlers the function runs, and a few switches for what goes wrong.
 */
export async function tableWorld(
  role: 'gm' | 'player',
  specs: TableBoardSpec[],
  /** The character the person's own token stands for, when it is one. */
  mineCharacterId: string | null = null,
  options: { readTraps?: boolean } = {},
): Promise<TableWorld> {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  const campaignStore = createFakeCampaignStore();
  const campaignId =
    role === 'gm'
      ? campaignStore.seedCampaign(USER, 'La mina')
      : campaignStore.withPlayer('owner', USER);
  const characters = createFakeCharacterStore();
  const names: Record<string, string> = {};
  const seatStore = createFakeSeatStore({ campaigns: campaignStore, characters, names });
  const seats = seatStore.as(USER);
  let seated = 0;
  const seatOf: Record<string, string> = {};
  const cast: TableWorld['cast'] = async (userId, characterName) => {
    seated += 1;
    const characterId = `d0000000-0000-4000-8000-${String(seated).padStart(12, '0')}`;
    const created = await characters
      .as(userId)
      .create(fighterCharacter({ id: characterId, name: characterName }), 'srd-5.2');
    if (!created.ok) throw new Error(created.error);
    await seats.assignCharacter(seatOf[userId] as string, characterId);
    for (const fake of fakes.values()) {
      fake.store.cast.push({
        characterId,
        name: characterName,
        ownerId: userId,
        traits: { category: 'medium', speedFeet: 30, darkvisionFeet: 0 },
        portraitAssetId: null,
        defaultPortrait: null,
      });
    }
  };
  const seat: TableWorld['seat'] = async (userId, characterName, displayName) => {
    names[userId] = displayName ?? userId;
    const made = await seats.addSeat(campaignId, 'player');
    if (!made.ok) throw new Error(made.error);
    const invite = await seats.createInvite(made.value);
    if (!invite.ok) throw new Error(invite.error);
    await seatStore.as(userId).acceptInvite(invite.value);
    seatOf[userId] = made.value;
    await cast(userId, characterName);
  };
  const fakes = new Map<string, FakeBoard>();
  const kept = [...specs];
  const firstActive = specs.find((spec) => spec.active) ?? specs[0];
  let activeId = firstActive?.id ?? null;
  for (const spec of specs) {
    const fake = createFakeBoard(
      loaded(spec, campaignId, spec.id === activeId, mineCharacterId),
      options,
    );
    fake.store.setRole(USER, role);
    fakes.set(spec.id, fake);
  }
  function setActive(boardId: string) {
    activeId = boardId;
    for (const [id, fake] of fakes) fake.store.board.active = id === boardId;
    listed = null;
  }
  const summaries = (): BoardSummary[] =>
    kept.map((spec, index) => ({
      id: spec.id,
      name: spec.name,
      version: 7,
      createdAt: `2026-12-1${index}T10:00:00.000Z`,
      active: spec.id === activeId,
      ...(spec.sourceMapId ? { sourceMapId: spec.sourceMapId } : {}),
    }));
  let listed: BoardSummary[] | null = null;
  let deleteFailure: BoardFailure | null = null;
  const dropBoard = (boardId: string) => {
    kept.splice(
      kept.findIndex((spec) => spec.id === boardId),
      1,
    );
    fakes.delete(boardId);
    if (activeId === boardId) activeId = null;
    listed = null;
  };
  let listFailure: BoardFailure | null = null;
  let viewFailure: BoardFailure | null = null;
  let held: Pending[] | null = null;
  let secretsFailure: BoardFailure | null = null;
  let heldSecrets: PendingSecrets[] | null = null;
  const asked: SecretsRequest[] = [];
  const views: ViewRequest[] = [];
  const gateway: TableWorld['gateway'] = {
    views,
    asked,
    failSecrets: (failure) => {
      secretsFailure = failure;
    },
    holdSecrets() {
      heldSecrets = [];
      return heldSecrets;
    },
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
    activations: [],
    moveGroup: setActive,
    deletions: [],
    failDelete: (failure) => {
      deleteFailure = failure;
    },
    dropBoard,
    async deleteBoard({ id: boardId }) {
      gateway.deletions.push(boardId);
      if (deleteFailure) return deleteFailure;
      if (!fakes.has(boardId)) return { ok: false, error: 'board_not_found' };
      dropBoard(boardId);
      return { ok: true, value: null };
    },
    async listBoards() {
      gateway.lists += 1;
      const all = listed ?? summaries();
      return listFailure ?? { ok: true, value: role === 'gm' ? all : all.filter((b) => b.active) };
    },
    async activate(boardId) {
      gateway.activations.push(boardId);
      const reply = await (fakes.get(boardId) as FakeBoard).as(USER).activate(boardId);
      if (!reply.ok) return reply;
      setActive(boardId);
      return reply;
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
    async secrets(request) {
      asked.push(request);
      if (secretsFailure) return secretsFailure;
      const answer = (fakes.get(request.boardId) as FakeBoard).as(USER).secrets(request);
      if (!heldSecrets) return answer;
      const waiting = heldSecrets;
      return new Promise((resolve) => {
        waiting.push({ request, settle: resolve });
      });
    },
    search: (request) => (fakes.get(request.boardId) as FakeBoard).as(USER).search(request),
    secretAct: (request) => (fakes.get(request.boardId) as FakeBoard).as(USER).secretAct(request),
    move: (request) => (fakes.get(request.boardId) as FakeBoard).as(USER).move(request),
    fog: (request) => (fakes.get(request.boardId) as FakeBoard).as(USER).fog(request),
    door: (request) => (fakes.get(request.boardId) as FakeBoard).as(USER).door(request),
    edges: (request) => (fakes.get(request.boardId) as FakeBoard).as(USER).edges(request),
    placeMany: (request) => (fakes.get(request.boardId) as FakeBoard).as(USER).placeMany(request),
    place: (request) => (fakes.get(request.boardId) as FakeBoard).as(USER).place(request),
    remove: (request) => (fakes.get(request.boardId) as FakeBoard).as(USER).remove(request),
    patch: (request) => (fakes.get(request.boardId) as FakeBoard).as(USER).patch(request),
    copy: (request) => (fakes.get(request.boardId) as FakeBoard).as(USER).copy(request),
    disguise: (request) => (fakes.get(request.boardId) as FakeBoard).as(USER).disguise(request),
    reveal: (request) => (fakes.get(request.boardId) as FakeBoard).as(USER).reveal(request),
    setBars: (request) => (fakes.get(request.boardId) as FakeBoard).as(USER).setBars(request),
    ambient: (request) => (fakes.get(request.boardId) as FakeBoard).as(USER).ambient(request),
    route: (request) => (fakes.get(request.boardId) as FakeBoard).as(USER).route(request),
    setRoute: (request) => (fakes.get(request.boardId) as FakeBoard).as(USER).setRoute(request),
    setBorder: (request) => (fakes.get(request.boardId) as FakeBoard).as(USER).setBorder(request),
    setNoticeDc: (request) =>
      (fakes.get(request.boardId) as FakeBoard).as(USER).setNoticeDc(request),
    removeCopies: (request) =>
      (fakes.get(request.boardId) as FakeBoard).as(USER).removeCopies(request),
    create: (request) => [...fakes.values()][0]?.as(USER).create(request) as never,
    transfer: (boardId, version) =>
      (fakes.get(boardId) as FakeBoard).as(USER).transfer(boardId, version),
    gather: (boardId, version) =>
      (fakes.get(boardId) as FakeBoard).as(USER).gather(boardId, version),
    goToMap: (campaignId, mapId) =>
      [...fakes.values()][0]?.as(USER).goToMap(campaignId, mapId) as never,
  };
  return { gateway, fakes, campaignId, auth, campaignStore, characters, seats, seat, cast };
}

/** Reads the board again, as when the page comes back to sight, until what the server answers is on the screen. */
export async function reloadBoard(world: TableWorld): Promise<void> {
  const asked = world.gateway.views.length;
  await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
  await waitFor(() => expect(world.gateway.views.length).toBeGreaterThan(asked));
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
}
