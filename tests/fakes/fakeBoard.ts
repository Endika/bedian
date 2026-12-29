import type { BoardFailure, BoardGateway } from '../../src/application/board/BoardGateway';
import {
  secretsAnswerFromJson,
  viewAnswerFromJson,
} from '../../src/application/board/boardAnswers';
import { encodeFog } from '../../src/application/board/fogCodec';
import { packMap } from '../../src/application/board/mapCodec';
import { webCryptoSha256 } from '../../src/application/dice/verifyCommitment';
import { COVER_PORTRAITS } from '../../src/content/people/coverPortraits';
import type { MoveReason } from '../../src/domain/board/MoveError';
import { srdCombat } from '../../src/domain/mechanics/srd/srdCombat';
import { srdMovement } from '../../src/domain/mechanics/srd/srdMovement';
import { srdPerception } from '../../src/domain/mechanics/srd/srdPerception';
import { srdVision } from '../../src/domain/mechanics/srd/srdVision';
import { createActivateHandler } from '../../src/server/board/activateHandler';
import { createAmbientHandler } from '../../src/server/board/ambientHandler';
import { createBarsHandler } from '../../src/server/board/barsHandler';
import { createBorderHandler } from '../../src/server/board/borderHandler';
import { createCopyHandler } from '../../src/server/board/copyHandler';
import { createBoardMaker, createCreateHandler } from '../../src/server/board/createHandler';
import { createDisguiseHandler } from '../../src/server/board/disguiseHandler';
import { createDoorHandler } from '../../src/server/board/doorHandler';
import { createEdgesHandler } from '../../src/server/board/edgesHandler';
import { createFogHandler } from '../../src/server/board/fogHandler';
import { createGatherHandler } from '../../src/server/board/gatherHandler';
import { createGoToMapHandler } from '../../src/server/board/goToMapHandler';
import { createMoveHandler } from '../../src/server/board/moveHandler';
import { createNoticeDcHandler } from '../../src/server/board/noticeDcHandler';
import { createPatchHandler } from '../../src/server/board/patchHandler';
import { createPlaceHandler } from '../../src/server/board/placeHandler';
import { createPlaceManyHandler } from '../../src/server/board/placeManyHandler';
import type { LoadedBoard } from '../../src/server/board/ports';
import { createRemoveCopiesHandler } from '../../src/server/board/removeCopiesHandler';
import { createRemoveHandler } from '../../src/server/board/removeHandler';
import { createRevealHandler } from '../../src/server/board/revealHandler';
import { createRouteHandler } from '../../src/server/board/routeHandler';
import { createSearchCore, createSearchHandler } from '../../src/server/board/searchHandler';
import { createSecretActHandler } from '../../src/server/board/secretActHandler';
import { createSecretsHandler } from '../../src/server/board/secretsHandler';
import { createTransferHandler } from '../../src/server/board/transferHandler';
import { createTrapFinisher } from '../../src/server/board/trapFinish';
import { createViewHandler } from '../../src/server/board/viewHandler';
import {
  createFakeActivator,
  createFakeBoardCreator,
  createFakeBoardSources,
  createFakeMapLibrary,
  type FakeActivator,
  type FakeBoardCreator,
  type FakeMapLibrary,
} from './fakeBoardCreator';
import { conditionIds, createFakeBoardStore, type FakeBoardStore } from './fakeBoardStore';
import { createFakeCombats } from './fakeCombats';
import { createFakeSearchStore } from './fakeSearchStore';
import { createFakeTraps } from './fakeTrapStates';
import { createFakeWalkStore } from './fakeWalkStore';

export type FakeBoard = {
  /** The gateway as one person sees it: the same handlers the function runs, over an in-memory board. */
  as(userId: string): BoardGateway;
  store: FakeBoardStore;
  /** The maps of each person's library. */
  library: FakeMapLibrary;
  /** The boards made since the start, besides the one the fake began with. */
  creator: FakeBoardCreator;
  /** The boards `goToMap` made the active one, in order. */
  goneTo: FakeActivator;
  /** How many times the townsfolk were walked, and whether the table is in a combat, where they stand still. */
  ambient: { walked: number; fighting: boolean };
  /** The routes the fake server keeps, by token. */
  routes: Map<string, { x: number; y: number }[]>;
  /** The d20 every search of the fake table rolls, and the bonus of Perception its characters have. */
  dice: { natural: number; bonus: number };
  /** What became of the traps of the board, and what was asked of them. */
  traps: ReturnType<typeof createFakeTraps>['fake'];
};

/** What the function would answer, as the gateway reads it: a failure of the server is just unknown. */
function failure(reply: { error: string; reason?: MoveReason; step?: number }): BoardFailure {
  if (reply.reason !== undefined) {
    return { ok: false, error: 'move_refused', reason: reply.reason, step: reply.step as number };
  }
  return { ok: false, error: (reply.error === 'unavailable' ? 'unknown' : reply.error) as never };
}

/** The slugs of the ambient library the fake server accepts. */
const AMBIENT_SCRIPTS: ReadonlySet<string> = new Set(['guardia-de-ronda']);

const movementFor = (profileId: string) => (profileId === 'srd-5.2' ? srdMovement : null);
const visionFor = (profileId: string) => (profileId === 'srd-5.2' ? srdVision : null);

/** `readTraps`: the secrets of the game master tell what became of the traps, at the cost of one more wait on every answer. */
export function createFakeBoard(
  initial: LoadedBoard,
  { readTraps = false }: { readTraps?: boolean } = {},
): FakeBoard {
  const store = createFakeBoardStore(initial);
  const move = createMoveHandler({ store, roles: store, movementFor, visionFor });
  const door = createDoorHandler({ store, roles: store, visionFor });
  const edges = createEdgesHandler({ store, roles: store, visionFor });
  const fog = createFogHandler({ store, roles: store });
  const view = createViewHandler({
    store,
    roles: store,
    seats: store,
    visionFor,
    encode: { map: packMap, fog: encodeFog },
  });
  let placed = 0;
  const place = createPlaceHandler({
    store,
    roles: store,
    roster: store,
    bestiary: store,
    visionFor,
    ambientScripts: AMBIENT_SCRIPTS,
    newId: () => `a4000000-0000-4000-8000-${String(++placed).padStart(12, '0')}`,
  });
  let placedMany = 0;
  const placeMany = createPlaceManyHandler({
    store,
    roles: store,
    roster: store,
    bestiary: store,
    visionFor,
    ambientScripts: AMBIENT_SCRIPTS,
    newId: () => `a5000000-0000-4000-8000-${String(++placedMany).padStart(12, '0')}`,
  });
  const activate = createActivateHandler({ store, roles: store, activator: store });
  const remove = createRemoveHandler({ store, roles: store, visionFor });
  const patch = createPatchHandler({
    store,
    roles: store,
    vitals: store,
    conditions: { idsOf: conditionIds },
    visionFor,
  });
  let copied = 0;
  const copy = createCopyHandler({
    store,
    roles: store,
    visionFor,
    newId: () => `a6000000-0000-4000-8000-${String(++copied).padStart(12, '0')}`,
  });
  const removeCopies = createRemoveCopiesHandler({ store, roles: store, visionFor });
  const disguise = createDisguiseHandler({
    store,
    roles: store,
    visionFor,
    portraits: COVER_PORTRAITS,
  });
  const reveal = createRevealHandler({ store, roles: store, visionFor });
  const traps = createFakeTraps();
  const secrets = createSecretsHandler({
    store,
    roles: store,
    seats: store,
    ...(readTraps && { traps: traps.states }),
  });
  const secretAct = createSecretActHandler({
    store,
    roles: store,
    states: traps.states,
    finish: createTrapFinisher(traps.deps),
  });
  const dice = { natural: 10, bonus: 2 };
  const combats = createFakeCombats(store);
  const search = createSearchHandler({
    store,
    roles: store,
    core: createSearchCore({
      store,
      searches: createFakeSearchStore(store, combats),
      combats,
      roller: async ({ requestKey, spec }) => ({
        ok: true,
        roll: { id: requestKey, spec, total: dice.natural + dice.bonus, natural: dice.natural },
      }),
      notice: {
        perceptionFor: (id) => (id === 'srd-5.2' ? srdPerception : null),
        skills: { of: async () => new Map([['perception', dice.bonus]]) },
      },
      visionFor,
      combatFor: (id) => (id === 'srd-5.2' ? srdCombat : null),
      sha256: webCryptoSha256,
    }),
  });
  const bars = createBarsHandler({ store, roles: store });
  const border = createBorderHandler({ store, roles: store });
  const noticeDc = createNoticeDcHandler({
    store,
    roles: store,
    perceptionFor: () => srdPerception,
    skills: { of: async () => new Map([['stealth', 3]]) },
  });
  const library = createFakeMapLibrary();
  const creator = createFakeBoardCreator([initial.campaignId]);
  let created = 0;
  const making = {
    boards: creator,
    roles: store,
    library,
    townsfolk: { ofMap: async () => [] },
    profiles: store,
    bestiary: store,
    visionFor,
    newId: () => `a2000000-0000-4000-8000-${String(++created).padStart(12, '0')}`,
  };
  let transferred = 0;
  const transfer = createTransferHandler({
    store,
    roles: store,
    parties: { holdingParty: async () => [] },
    visionFor,
    newId: () => `a7000000-0000-4000-8000-${String(++transferred).padStart(12, '0')}`,
  });
  let gathered = 0;
  const gather = createGatherHandler({
    store,
    roles: store,
    roster: store,
    placement: {
      unplacedIn: async () =>
        store.cast
          .map(({ characterId }) => characterId)
          .filter((id) => !store.board.tokens.some(({ characterId }) => characterId === id)),
    },
    tables: { load: async () => null },
    bestiary: store,
    visionFor,
    newId: () => `a8000000-0000-4000-8000-${String(++gathered).padStart(12, '0')}`,
  });
  const ambient = { walked: 0, fighting: false };
  const walkAmbient = createAmbientHandler({
    store,
    roles: store,
    async walk(board) {
      ambient.walked += 1;
      store.board.version = board.version + 1;
      return { ok: true, version: store.board.version };
    },
    fighting: async () => ambient.fighting,
  });
  const walks = createFakeWalkStore();
  const route = createRouteHandler({
    store,
    roles: store,
    walks,
    patrolling: new Set(['guardia-de-ronda']),
  });
  const create = createCreateHandler(making);
  const goneTo = createFakeActivator();
  const goToMap = createGoToMapHandler({
    roles: store,
    sources: createFakeBoardSources(creator),
    make: createBoardMaker(making),
    activator: goneTo,
  });
  return {
    store,
    traps: traps.fake,
    dice,
    goneTo,
    ambient,
    routes: walks.routes,
    library,
    creator,
    as: (userId) => ({
      async move(request) {
        const reply = await move(userId, request);
        if (reply.ok) {
          return {
            ok: true,
            value: { version: reply.version, cost: reply.cost, tokens: reply.tokens },
          };
        }
        return failure(reply);
      },
      async door(request) {
        const reply = await door(userId, request);
        if (reply.ok) {
          return {
            ok: true,
            value: { version: reply.version, edge: reply.edge, state: reply.state },
          };
        }
        return failure(reply);
      },
      async edges({ boardId, version, changes }) {
        const reply = await edges(userId, {
          boardId,
          version,
          edges: changes.map(({ edge, to }) => ({
            edge,
            kind: to.kind,
            ...('state' in to ? { state: to.state } : {}),
          })),
        });
        return reply.ok
          ? { ok: true, value: { version: reply.version, changed: reply.changed } }
          : failure(reply);
      },
      async fog({ boardId, cells, mode }) {
        const reply = await fog(userId, {
          boardId,
          cells: cells.map(({ x, y }) => [x, y]),
          mode,
        });
        return reply.ok ? { ok: true, value: { version: reply.version } } : failure(reply);
      },
      async ambient({ boardId, version }) {
        const reply = await walkAmbient(userId, { boardId, version });
        return reply.ok ? { ok: true, value: { version: reply.version } } : failure(reply);
      },
      async route({ boardId, tokenId }) {
        const reply = await route(userId, { boardId, tokenId });
        return reply.ok ? { ok: true, value: { route: reply.route } } : failure(reply);
      },
      async setRoute({ boardId, tokenId, route: cells }) {
        const reply = await route(userId, { boardId, tokenId, route: cells });
        return reply.ok ? { ok: true, value: { route: reply.route } } : failure(reply);
      },
      async viewAs({ boardId, viewer }) {
        const reply = await view(userId, { boardId, as: viewer });
        if (!reply.ok) return failure(reply);
        const { ok: _ok, ...answer } = reply;
        const value = viewAnswerFromJson(JSON.parse(JSON.stringify(answer)));
        return value ? { ok: true, value } : failure({ error: 'unavailable' });
      },
      async secrets({ boardId, viewer }) {
        const reply = await secrets(userId, { boardId, viewer });
        if (!reply.ok) return failure(reply);
        const { ok: _ok, ...answer } = reply;
        const value = secretsAnswerFromJson(JSON.parse(JSON.stringify(answer)));
        return value ? { ok: true, value } : failure({ error: 'unavailable' });
      },
      async search(request) {
        const reply = await search(userId, request);
        if (!reply.ok) return failure(reply);
        const { ok: _ok, ...value } = reply;
        return { ok: true, value };
      },
      async secretAct(request) {
        const reply = await secretAct(userId, request);
        return reply.ok ? { ok: true, value: {} } : failure(reply);
      },
      async place(request) {
        const reply = await place(userId, request);
        if (!reply.ok) return failure(reply);
        return {
          ok: true,
          value: { version: reply.version, tokenId: reply.tokenId, tokens: reply.tokens },
        };
      },
      async placeMany(request) {
        const reply = await placeMany(userId, request);
        if (!reply.ok) return failure(reply);
        return {
          ok: true,
          value: { version: reply.version, tokenIds: reply.tokenIds, tokens: reply.tokens },
        };
      },
      async activate(boardId) {
        const reply = await activate(userId, { boardId });
        return reply.ok ? { ok: true, value: { boardId: reply.boardId } } : failure(reply);
      },
      async deleteBoard({ id }) {
        const at = creator.made.findIndex((made) => made.id === id);
        const made = creator.made[at];
        if (!made || (await store.roleOf(made.campaignId, userId)) !== 'gm') {
          return failure({ error: 'board_not_found' });
        }
        creator.made.splice(at, 1);
        return { ok: true, value: null };
      },
      async goToMap(campaignId, mapId) {
        const reply = await goToMap(userId, { campaignId, mapId });
        return reply.ok
          ? { ok: true, value: { boardId: reply.boardId, created: reply.created } }
          : failure(reply);
      },
      async transfer(boardId, version) {
        const reply = await transfer(userId, { boardId, version });
        if (!reply.ok) return failure(reply);
        const { ok: _ok, ...value } = reply;
        return { ok: true, value };
      },
      async gather(boardId, version) {
        const reply = await gather(userId, { boardId, version });
        return reply.ok
          ? { ok: true, value: { placed: reply.placed, version: reply.version } }
          : failure(reply);
      },
      async remove(request) {
        const reply = await remove(userId, request);
        return reply.ok
          ? { ok: true, value: { version: reply.version, tokens: reply.tokens } }
          : failure(reply);
      },
      async patch(request) {
        const reply = await patch(userId, request);
        return reply.ok
          ? { ok: true, value: { version: reply.version, tokens: reply.tokens } }
          : failure(reply);
      },
      async copy(request) {
        const reply = await copy(userId, request);
        return reply.ok
          ? {
              ok: true,
              value: { version: reply.version, tokenIds: reply.tokenIds, tokens: reply.tokens },
            }
          : failure(reply);
      },
      async disguise(request) {
        const reply = await disguise(userId, request);
        return reply.ok
          ? { ok: true, value: { version: reply.version, tokens: reply.tokens } }
          : failure(reply);
      },
      async reveal(request) {
        const reply = await reveal(userId, request);
        return reply.ok
          ? { ok: true, value: { version: reply.version, tokens: reply.tokens } }
          : failure(reply);
      },
      async setBars(request) {
        const reply = await bars(userId, request);
        return reply.ok
          ? { ok: true, value: { version: reply.version, tokens: reply.tokens } }
          : failure(reply);
      },
      async setBorder(request) {
        const reply = await border(userId, request);
        return reply.ok
          ? { ok: true, value: { version: reply.version, tokens: reply.tokens } }
          : failure(reply);
      },
      async setNoticeDc(request) {
        const reply = await noticeDc(userId, request);
        return reply.ok
          ? { ok: true, value: { version: reply.version, tokens: reply.tokens } }
          : failure(reply);
      },
      async removeCopies(request) {
        const reply = await removeCopies(userId, request);
        return reply.ok
          ? { ok: true, value: { version: reply.version, tokens: reply.tokens } }
          : failure(reply);
      },
      async create(request) {
        const reply = await create(userId, request);
        return reply.ok
          ? {
              ok: true,
              value: {
                boardId: reply.boardId,
                version: reply.version,
                ...(reply.reused && { reused: true }),
              },
            }
          : failure(reply);
      },
      async listBoards(campaignId) {
        const roles = await store.roleOf(campaignId, userId);
        if (!roles) return { ok: true, value: [] };
        return {
          ok: true,
          value: creator.made
            .filter((board) => board.campaignId === campaignId)
            .map(({ id, name, createdAt }) => ({
              id,
              name,
              version: 1,
              createdAt,
              active: id === store.board.id && store.board.active,
            })),
        };
      },
    }),
  };
}
