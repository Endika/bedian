import type { EdgeChange } from '../../../domain/board/edgeChanges';
import type { Cell } from '../../../domain/board/edges';
import type { BoardResult } from './results';

export type EdgesRequest = { boardId: string; version: number; changes: readonly EdgeChange[] };

/** Same version when nothing changed; `changed` counts edges. */
export type EdgesAnswer = { version: number; changed: number };

export type FogMode = 'cover' | 'reveal';

export type FogRequest = {
  boardId: string;
  version: number;
  cells: readonly Cell[];
  mode: FogMode;
};

export type FogAnswer = { version: number };

export type RouteRequest = { boardId: string; tokenId: string };

/** 1 to 20 cells in walking order; null takes the route away. */
export type SetRouteRequest = RouteRequest & { route: readonly Cell[] | null };

export type RouteAnswer = { route: Cell[] };

export type AmbientRequest = { boardId: string; version: number };

export type AmbientAnswer = { version: number };

export type BoardTerrain = {
  /** Game master only. A secret door stays a wall to the players. */
  edges(request: EdgesRequest): Promise<BoardResult<EdgesAnswer>>;
  /** Game master only. A cell a token sees now is seen whatever is covered. */
  fog(request: FogRequest): Promise<BoardResult<FogAnswer>>;
  /** Game master only. In a combat nobody moves. */
  ambient(request: AmbientRequest): Promise<BoardResult<AmbientAnswer>>;
  /** Game master only, patrol scripts only; nobody else is ever told the route. */
  route(request: RouteRequest): Promise<BoardResult<RouteAnswer>>;
  /** Game master only. It starts from its first point; nothing a player is shown changes. */
  setRoute(request: SetRouteRequest): Promise<BoardResult<RouteAnswer>>;
};
