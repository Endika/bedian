import { bearerJwt, createResponder, parseJson, readLimited } from '../http';
import type { ActivateError, ActivateReply } from './activateHandler';
import type { AmbientError, AmbientReply } from './ambientHandler';
import type { BarsError, BarsReply } from './barsHandler';
import type { BorderError, BorderReply } from './borderHandler';
import type { CopyError, CopyReply } from './copyHandler';
import type { CreateError, CreateReply } from './createHandler';
import type { DisguiseError, DisguiseReply } from './disguiseHandler';
import type { DoorError, DoorReply } from './doorHandler';
import type { EdgesError, EdgesReply } from './edgesHandler';
import type { FogError, FogReply } from './fogHandler';
import type { GatherError, GatherReply } from './gatherHandler';
import type { GoToMapError, GoToMapReply } from './goToMapHandler';
import type { MoveError, MoveReply } from './moveHandler';
import type { NoticeDcError, NoticeDcReply } from './noticeDcHandler';
import type { PatchError, PatchReply } from './patchHandler';
import type { PlaceError, PlaceReply } from './placeHandler';
import type { PlaceManyError, PlaceManyReply } from './placeManyHandler';
import type { RemoveCopiesError, RemoveCopiesReply } from './removeCopiesHandler';
import type { RemoveError, RemoveReply } from './removeHandler';
import type { RevealError, RevealReply } from './revealHandler';
import type { RouteError, RouteReply } from './routeHandler';
import type { SearchError, SearchReply } from './searchHandler';
import type { SecretActError, SecretActReply } from './secretActHandler';
import type { SecretsError, SecretsReply } from './secretsHandler';
import type { TransferError, TransferReply } from './transferHandler';
import type { ViewError, ViewReply } from './viewHandler';

export type BoardHttpDeps = {
  /** The id of the person a JWT belongs to, or null if it is not a valid session. */
  authenticate(jwt: string): Promise<string | null>;
  move(userId: string, body: unknown): Promise<MoveReply>;
  search(userId: string, body: unknown): Promise<SearchReply>;
  door(userId: string, body: unknown): Promise<DoorReply>;
  edges(userId: string, body: unknown): Promise<EdgesReply>;
  fog(userId: string, body: unknown): Promise<FogReply>;
  view(userId: string, body: unknown): Promise<ViewReply>;
  secrets(userId: string, body: unknown): Promise<SecretsReply>;
  secretAct(userId: string, body: unknown): Promise<SecretActReply>;
  create(userId: string, body: unknown): Promise<CreateReply>;
  place(userId: string, body: unknown): Promise<PlaceReply>;
  placeMany(userId: string, body: unknown): Promise<PlaceManyReply>;
  activate(userId: string, body: unknown): Promise<ActivateReply>;
  goToMap(userId: string, body: unknown): Promise<GoToMapReply>;
  transfer(userId: string, body: unknown): Promise<TransferReply>;
  gather(userId: string, body: unknown): Promise<GatherReply>;
  remove(userId: string, body: unknown): Promise<RemoveReply>;
  patch(userId: string, body: unknown): Promise<PatchReply>;
  copy(userId: string, body: unknown): Promise<CopyReply>;
  removeCopies(userId: string, body: unknown): Promise<RemoveCopiesReply>;
  disguise(userId: string, body: unknown): Promise<DisguiseReply>;
  reveal(userId: string, body: unknown): Promise<RevealReply>;
  bars(userId: string, body: unknown): Promise<BarsReply>;
  border(userId: string, body: unknown): Promise<BorderReply>;
  noticeDc(userId: string, body: unknown): Promise<NoticeDcReply>;
  ambient(userId: string, body: unknown): Promise<AmbientReply>;
  route(userId: string, body: unknown): Promise<RouteReply>;
  /** The one web origin allowed to call the function from a browser. */
  allowedOrigin: string;
};

export const MAX_BODY_BYTES = 16384;

const STATUS: Record<
  | MoveError
  | SearchError
  | DoorError
  | EdgesError
  | FogError
  | ViewError
  | SecretsError
  | SecretActError
  | CreateError
  | PlaceError
  | PlaceManyError
  | ActivateError
  | GoToMapError
  | TransferError
  | GatherError
  | RemoveError
  | PatchError
  | CopyError
  | RemoveCopiesError
  | DisguiseError
  | RevealError
  | BarsError
  | BorderError
  | NoticeDcError
  | AmbientError
  | RouteError
  | 'unauthorized'
  | 'method_not_allowed'
  | 'payload_too_large'
  | 'not_found',
  number
> = {
  invalid_request: 400,
  unauthorized: 401,
  not_your_token: 403,
  not_your_turn: 403,
  forbidden: 403,
  too_far_from_door: 403,
  board_not_found: 404,
  campaign_not_found: 404,
  map_not_found: 404,
  player_not_found: 404,
  zone_not_found: 404,
  owner_not_player: 422,
  character_not_cast: 422,
  token_not_found: 404,
  not_found: 404,
  method_not_allowed: 405,
  stale_version: 409,
  turn_moved: 409,
  cannot_act: 409,
  nothing_left: 409,
  conflict: 409,
  must_stand: 409,
  too_many_boards: 409,
  in_combat: 409,
  map_too_crowded: 409,
  board_full: 409,
  no_party: 409,
  no_room: 409,
  nobody_to_gather: 409,
  no_room_for_copies: 409,
  token_linked: 409,
  character_on_board: 409,
  payload_too_large: 413,
  rate_limited: 429,
  move_refused: 422,
  move_blocked: 422,
  out_of_bounds: 422,
  cell_blocked: 422,
  cell_occupied: 422,
  not_a_door: 422,
  door_locked: 422,
  not_a_secret_door: 422,
  unavailable: 500,
};

const ROUTES = [
  'move',
  'search',
  'door',
  'edges',
  'fog',
  'view-as',
  'secrets',
  'secret-act',
  'create',
  'place',
  'place-many',
  'remove',
  'patch',
  'copy',
  'remove-copies',
  'disguise',
  'reveal',
  'bars',
  'border',
  'notice-dc',
  'ambient',
  'route',
  'activate',
  'go-to-map',
  'transfer',
  'gather',
] as const;
type Route = (typeof ROUTES)[number];

const HANDLER_OF = {
  move: 'move',
  search: 'search',
  door: 'door',
  edges: 'edges',
  fog: 'fog',
  'view-as': 'view',
  secrets: 'secrets',
  'secret-act': 'secretAct',
  create: 'create',
  place: 'place',
  'place-many': 'placeMany',
  remove: 'remove',
  patch: 'patch',
  copy: 'copy',
  'remove-copies': 'removeCopies',
  disguise: 'disguise',
  reveal: 'reveal',
  bars: 'bars',
  border: 'border',
  'notice-dc': 'noticeDc',
  ambient: 'ambient',
  route: 'route',
  activate: 'activate',
  'go-to-map': 'goToMap',
  transfer: 'transfer',
  gather: 'gather',
} as const satisfies Record<Route, keyof BoardHttpDeps>;

const routeOf = (request: Request): Route | null => {
  const last = new URL(request.url).pathname.split('/').filter(Boolean).at(-1);
  return ROUTES.find((route) => route === last) ?? null;
};

/**
 * Turns a request to `board/move`, `board/search`, `board/door`, `board/edges`, `board/fog`, `board/view-as`, `board/secrets`, `board/secret-act`, `board/create`, `board/place`, `board/place-many`, `board/remove`, `board/patch`, `board/copy`, `board/remove-copies`, `board/disguise`, `board/reveal`, `board/bars`, `board/border`, `board/notice-dc`, `board/ambient`, `board/route`, `board/activate`, `board/go-to-map`, `board/transfer` or `board/gather` into a response. An error carries a short code, and
 * a refused move also the rule it broke and the step: never a message, a table or a provider.
 */
export function createBoardHttpHandler(deps: BoardHttpDeps) {
  const { preflight, json } = createResponder(deps.allowedOrigin);
  const fail = (error: keyof typeof STATUS, extra: object = {}) =>
    json(STATUS[error], { error, ...extra });

  return async (request: Request): Promise<Response> => {
    if (request.method === 'OPTIONS') return preflight();
    if (request.method !== 'POST') return fail('method_not_allowed');
    const route = routeOf(request);
    if (!route) return fail('not_found');
    try {
      const jwt = bearerJwt(request);
      const userId = jwt ? await deps.authenticate(jwt) : null;
      if (!userId) return fail('unauthorized');
      const text = await readLimited(request, MAX_BODY_BYTES);
      if (text === null) return fail('payload_too_large');
      const body = parseJson(text);
      const reply = await deps[HANDLER_OF[route]](userId, body);
      if (reply.ok) {
        const { ok: _ok, ...answer } = reply;
        return json(200, answer);
      }
      return 'reason' in reply
        ? fail(reply.error, { reason: reply.reason, step: reply.step })
        : fail(reply.error);
    } catch {
      return fail('unavailable');
    }
  };
}
