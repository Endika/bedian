import type { BoardToken, TokenCover } from '../../domain/board/BoardToken';
import { COVER_SIDES } from '../../domain/board/BoardToken';
import { CLUE_SENSES, SIZE_CATEGORIES, TOKEN_SIDES } from '../../domain/board/GridMap';
import { HP_STATES } from '../../domain/board/hitPoints';
import { isTokenBars, NO_BARS, type TokenBars } from '../../domain/board/tokenBars';
import {
  type DeathSaves,
  isConditionList,
  isDeathSaves,
  isExhaustion,
  NO_CONDITIONS,
  NO_DEATH_SAVES,
} from '../../domain/board/tokenConditions';
import { isHexColor } from '../../domain/shared/hexColor';
import {
  boolean,
  integer,
  isObject,
  list,
  literal,
  Mismatch,
  nullable,
  type Parser,
  readOrNull,
  shape,
  string,
  tagged,
  withOptional,
} from '../../domain/shared/schema';
import type {
  ActivatedBoard,
  BoardSummary,
  CopyAnswer,
  CreatedBoard,
  DoorAnswer,
  EdgesAnswer,
  FogAnswer,
  GatheredParty,
  MoveAnswer,
  PlaceManyAnswer,
  PlaceTokenAnswer,
  RouteAnswer,
  SearchAnswer,
  SecretsAnswer,
  TokensAnswer,
  TransferredGroup,
  ViewAnswer,
  WentToMap,
} from './BoardGateway';
import { decodeFog } from './fogCodec';
import { MAP_SCHEMA_VERSION, migrateMapData } from './mapCodec';

/** The bars of a token: the three places, each a bar or nothing. */
const bars: Parser<TokenBars> = (value) => {
  if (!isTokenBars(value)) throw new Mismatch();
  return value;
};

/** The colour of a border: lowercase `#rrggbb`. */
const hexColor: Parser<string> = (value) => {
  if (!isHexColor(value)) throw new Mismatch();
  return value;
};

/** The conditions of a token: ids of the rule profile, at most as many as the database allows. */
const conditions: Parser<readonly string[]> = (value) => {
  if (!isConditionList(value)) throw new Mismatch();
  return value;
};

/** The levels of exhaustion of a token. */
const exhaustion: Parser<number> = (value) => {
  if (!isExhaustion(value)) throw new Mismatch();
  return value;
};

/** The death saves of a token. */
const deathSaves: Parser<DeathSaves> = (value) => {
  if (!isDeathSaves(value)) throw new Mismatch();
  return value;
};

/** Only ever read through `nullable`, or by something that reads it strictly after. */
const plainObject: Parser<Record<string, unknown>> = (value) => {
  if (typeof value !== 'object' || Array.isArray(value)) throw new Mismatch();
  return value as Record<string, unknown>;
};

const coverShape = shape({
  label: string,
  side: literal(...COVER_SIDES),
  portrait: nullable(string),
});

/** A function that does not know the portrait of a disguise yet leaves it out: it reads as none. */
const cover: Parser<TokenCover> = (value) =>
  coverShape(isObject(value) ? { portrait: null, ...value } : value);

const tokenShape = shape({
  id: string,
  side: literal(...TOKEN_SIDES),
  ownerId: nullable(string),
  characterId: nullable(string),
  x: integer,
  y: integer,
  size: integer,
  category: literal(...SIZE_CATEGORIES),
  label: string,
  ambientScript: nullable(string),
  monsterId: nullable(string),
  speedFeet: integer,
  darkvisionFeet: integer,
  light: nullable(plainObject),
  visibleToParty: boolean,
  hidden: boolean,
  noticeDc: nullable(integer),
  hpCurrent: nullable(integer),
  hpMax: nullable(integer),
  hpState: nullable(literal(...HP_STATES)),
  bars,
  borderColor: nullable(hexColor),
  conditions,
  exhaustion,
  deathSaves,
  portraitAssetId: nullable(string),
  defaultPortrait: nullable(string),
  copyOf: nullable(string),
  cover: nullable(cover),
});

/** A function that does not know the creature, the hit points, the bars, the border, how hard it is to notice, the portrait, the stock portrait, the conditions or the death saves of a token yet leaves them out: they read as none. */
const token: Parser<BoardToken> = (value) =>
  tokenShape(
    isObject(value)
      ? {
          monsterId: null,
          hpCurrent: null,
          hpMax: null,
          hpState: null,
          bars: NO_BARS,
          borderColor: null,
          noticeDc: null,
          portraitAssetId: null,
          defaultPortrait: null,
          conditions: NO_CONDITIONS,
          exhaustion: 0,
          deathSaves: NO_DEATH_SAVES,
          ...value,
        }
      : value,
  );

const moveAnswer = shape({ version: integer, cost: integer, tokens: list(token) });

const placeAnswer = shape({ version: integer, tokenId: string, tokens: list(token) });

const placeManyAnswer = shape({ version: integer, tokenIds: list(string), tokens: list(token) });

const tokensAnswer = shape({ version: integer, tokens: list(token) });

const copyAnswer = shape({ version: integer, tokenIds: list(string), tokens: list(token) });

/** The answer of a copy as the function sends it, or null if it is not exactly that. */
export const copyAnswerFromJson = (raw: unknown): CopyAnswer | null => readOrNull(copyAnswer, raw);

const doorAnswer = shape({
  version: integer,
  edge: shape({ axis: literal('horizontal', 'vertical'), index: integer }),
  state: literal('open', 'closed', 'locked'),
});

/** The answer of a move as the function sends it, or null if it is not exactly that. */
export const moveAnswerFromJson = (raw: unknown): MoveAnswer | null => readOrNull(moveAnswer, raw);

const searchAnswer = withOptional(
  shape({ version: integer, total: integer, natural: integer, found: boolean }),
  { replayed: boolean },
);

/** The answer of a search as the function sends it, or null if it is not exactly that. */
export const searchAnswerFromJson = (raw: unknown): SearchAnswer | null =>
  readOrNull(searchAnswer, raw);

/** The answer of a place as the function sends it, or null if it is not exactly that. */
export const placeAnswerFromJson = (raw: unknown): PlaceTokenAnswer | null =>
  readOrNull(placeAnswer, raw);

/** The answer of a place-many as the function sends it, or null if it is not exactly that. */
export const placeManyAnswerFromJson = (raw: unknown): PlaceManyAnswer | null =>
  readOrNull(placeManyAnswer, raw);

/** The answer of a remove or a patch as the function sends it, or null if it is not exactly that. */
export const tokensAnswerFromJson = (raw: unknown): TokensAnswer | null =>
  readOrNull(tokensAnswer, raw);

const routeCells = list(shape({ x: integer, y: integer }));

/** The answer about the route of a patrol: its cells in order. Other fields a newer function may add are ignored. */
export function routeAnswerFromJson(raw: unknown): RouteAnswer | null {
  const route = readOrNull(routeCells, isObject(raw) ? raw.route : null);
  return route === null ? null : { route };
}

/** The answer of a fog stroke, or of a press that sets the townsfolk walking: the new version. Other fields a newer function may add are ignored. */
export function fogAnswerFromJson(raw: unknown): FogAnswer | null {
  const version =
    typeof raw === 'object' && raw !== null ? (raw as { version?: unknown }).version : null;
  return Number.isInteger(version) && (version as number) >= 1
    ? { version: version as number }
    : null;
}

export const doorAnswerFromJson = (raw: unknown): DoorAnswer | null => readOrNull(doorAnswer, raw);

/** The answer of an edges change: the new version and how many edges changed. Other fields a newer function may add are ignored. */
export function edgesAnswerFromJson(raw: unknown): EdgesAnswer | null {
  const { version, changed } = (typeof raw === 'object' && raw !== null ? raw : {}) as {
    version?: unknown;
    changed?: unknown;
  };
  return Number.isInteger(version) &&
    (version as number) >= 1 &&
    Number.isInteger(changed) &&
    (changed as number) >= 0
    ? { version: version as number, changed: changed as number }
    : null;
}

const viewAnswer = shape({
  version: integer,
  viewer: string,
  map: plainObject,
  backgroundAssetId: nullable(string),
  fog: string,
  tokens: list(token),
  viewers: list(string),
});

/**
 * The answer of a view as the function sends it, or null if it is not exactly that: the map must read
 * back as a map of the current version and the fog as exactly the memory of a map of that size.
 */
export function viewAnswerFromJson(raw: unknown): ViewAnswer | null {
  const answer = readOrNull(viewAnswer, raw);
  if (!answer) return null;
  const body = migrateMapData(answer.map, MAP_SCHEMA_VERSION);
  if (!body) return null;
  const fog = decodeFog(answer.fog, body.width, body.height);
  if (!fog) return null;
  return {
    version: answer.version,
    viewer: answer.viewer,
    map: {
      ...body,
      tokens: [],
      background: answer.backgroundAssetId ? { assetId: answer.backgroundAssetId } : null,
    },
    fog,
    tokens: answer.tokens,
    viewers: answer.viewers,
  };
}

const createdBoard = shape({ boardId: string, version: integer });

/** The answer of a create as the function sends it, or null if it is not exactly that. */
export const createdBoardFromJson = (raw: unknown): CreatedBoard | null =>
  readOrNull(createdBoard, raw);

/** The answer of an activate as the function sends it, or null if it is not exactly that. */
export const activatedBoardFromJson = (raw: unknown): ActivatedBoard | null =>
  readOrNull(shape({ boardId: string }), raw);

/** Read loosely, as the answer is new: more fields than these are ignored and a missing `created` is read as no. */
const wentToMap: Parser<WentToMap> = (value) => {
  if (!isObject(value)) throw new Mismatch();
  const { boardId, created } = value;
  return { boardId: string(boardId), created: created === true };
};

/** The answer of a go-to-map as the function sends it, or null if it names no board. */
export const wentToMapFromJson = (raw: unknown): WentToMap | null => readOrNull(wentToMap, raw);

/** Strict, but for `elsewhere`, which an older function does not send: it reads as none. */
const transferredGroup: Parser<TransferredGroup> = (value) => {
  if (!isObject(value)) throw new Mismatch();
  const { elsewhere, ...rest } = value;
  return {
    ...shape({ fromBoardId: string, moved: integer, version: integer })(rest),
    elsewhere: elsewhere === undefined ? 0 : integer(elsewhere),
  };
};

/** The answer of a transfer as the function sends it, or null if it is not that. */
export const transferredGroupFromJson = (raw: unknown): TransferredGroup | null =>
  readOrNull(transferredGroup, raw);

const gatheredParty: Parser<GatheredParty> = shape({ placed: integer, version: integer });

/** The answer of a gather as the function sends it, or null if it is not that. */
export const gatheredPartyFromJson = (raw: unknown): GatheredParty | null =>
  readOrNull(gatheredParty, raw);

const boardRow = shape({
  id: string,
  name: string,
  version: integer,
  created_at: string,
  source_map_id: nullable(string),
  background_asset_id: nullable(string),
  campaigns: nullable(shape({ active_board_id: nullable(string) })),
});

/** The boards as the table sends them, or null if any row is not exactly a board. */
export function boardSummariesFromRows(raw: unknown): BoardSummary[] | null {
  const rows = readOrNull(list(boardRow), raw);
  return (
    rows?.map(
      ({ id, name, version, created_at, source_map_id, background_asset_id, campaigns }) => ({
        id,
        name,
        version,
        createdAt: created_at,
        sourceMapId: source_map_id,
        backgroundAssetId: background_asset_id,
        active: campaigns?.active_board_id === id,
      }),
    ) ?? null
  );
}

const zoneKind = literal('trap', 'secret', 'trigger', 'area');

const clueSense = literal(...CLUE_SENSES);

/** The clue is not in what a function from before clues sends, and then the zone is read as it always was. */
const foundZone = withOptional(shape({ id: string, kind: zoneKind, cells: list(integer) }), {
  clue: shape({ text: string, sense: clueSense }),
});

const zoneMark = shape({ tokenId: string, score: integer, dc: integer, found: boolean });

const secretZone = withOptional(
  shape({
    id: string,
    kind: zoneKind,
    name: string,
    dc: nullable(integer),
    skillId: nullable(string),
    cells: list(integer),
    marks: list(zoneMark),
  }),
  {
    clue: shape({ text: string, sense: clueSense, feet: integer }),
    trap: shape({ armed: boolean, timesSprung: integer, pending: boolean }),
    stepped: list(string),
  },
);

/** The creatures that hide, and what stirs where one does, are not in what a function from before them sends, and then there are none. */
const secretsAnswer = tagged<SecretsAnswer>('view', {
  gm: withOptional(
    shape({
      version: integer,
      viewer: string,
      view: literal('gm'),
      zones: list(secretZone),
    }),
    {
      hiding: list(
        shape({
          tokenId: string,
          name: string,
          dc: integer,
          cells: list(integer),
          marks: list(zoneMark),
        }),
      ),
    },
  ),
  found: withOptional(
    shape({
      version: integer,
      viewer: string,
      view: literal('found'),
      zones: list(foundZone),
    }),
    { stirs: list(shape({ id: string, cells: list(integer) })) },
  ),
});

/** The answer of an action on a zone: nothing but that it was done. */
export const secretActAnswerFromJson = (raw: unknown): Record<string, never> | null =>
  isObject(raw) ? {} : null;

/** The answer of a secrets request as the function sends it, or null if it is not exactly one of its two views. */
export const secretsAnswerFromJson = (raw: unknown): SecretsAnswer | null =>
  readOrNull(secretsAnswer, raw);
