import type { EdgeChange } from '../../../domain/board/edgeChanges';
import type { Cell } from '../../../domain/board/edges';
import type { BoardResult } from './results';

/** The game master changes edges of the board: all of them, judged against the version the screen is showing, or none. */
export type EdgesRequest = { boardId: string; version: number; changes: readonly EdgeChange[] };

/** The new version, or the same when every edge was already as asked, and how many edges were not. */
export type EdgesAnswer = { version: number; changed: number };

/** The game master's brush: `cover` takes cells back to unexplored for the party, `reveal` makes them explored. */
export type FogMode = 'cover' | 'reveal';

export type FogRequest = {
  boardId: string;
  /** The version of the board the screen is showing. */
  version: number;
  cells: readonly Cell[];
  mode: FogMode;
};

export type FogAnswer = { version: number };

/** The route a patrol walks, asked by the game master for a token of the board. */
export type RouteRequest = { boardId: string; tokenId: string };

/** Sets the route of a patrol from one to twenty cells in the order it walks them, or takes it away with null. */
export type SetRouteRequest = RouteRequest & { route: readonly Cell[] | null };

/** The route of a patrol, none (an empty list) when it has not one. */
export type RouteAnswer = { route: Cell[] };

/** The game master sets the townsfolk walking, judged against the version the screen is showing. */
export type AmbientRequest = { boardId: string; version: number };

/** The new version of the board, which moves by one whether somebody walked or not. */
export type AmbientAnswer = { version: number };

/** What the game master changes of the ground, the fog and who wanders on it. */
export type BoardTerrain = {
  /** Only for the game master. Makes the edges walls, windows, doors, secret doors or nothing, for everyone at once; the fog and the light follow. A secret door stays a wall to the players. */
  edges(request: EdgesRequest): Promise<BoardResult<EdgesAnswer>>;
  /** Only for the game master. Covers or reveals cells of the fog the whole party shares; a cell a token sees now is seen whatever is covered. */
  fog(request: FogRequest): Promise<BoardResult<FogAnswer>>;
  /** Only for the game master. Sets the townsfolk walking once, by rule: the board moves one version and the table is shown where they stand. In a combat nobody moves. */
  ambient(request: AmbientRequest): Promise<BoardResult<AmbientAnswer>>;
  /** Only for the game master, and only for a token whose script patrols. Reads the route it walks: nobody else is ever told it. */
  route(request: RouteRequest): Promise<BoardResult<RouteAnswer>>;
  /** Only for the game master. Sets the route a patrol walks, or takes it away; it starts from its first point. Nothing a player is shown changes. */
  setRoute(request: SetRouteRequest): Promise<BoardResult<RouteAnswer>>;
};
