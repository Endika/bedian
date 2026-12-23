import type { BoardToken, TokenCover } from '../../domain/board/BoardToken';
import { COVER_SIDES } from '../../domain/board/BoardToken';
import { CLUE_SENSES, SIZE_CATEGORIES, TOKEN_SIDES } from '../../domain/board/GridMap';
import { HP_STATES } from '../../domain/board/hitPoints';
import { isTokenBars, NO_BARS } from '../../domain/board/tokenBars';
import {
  isConditionList,
  isDeathSaves,
  isExhaustion,
  NO_CONDITIONS,
  NO_DEATH_SAVES,
} from '../../domain/board/tokenConditions';
import { isHexColor } from '../../domain/shared/hexColor';
import {
  boolean,
  fields,
  filled,
  integer,
  isObject,
  list,
  literal,
  nullable,
  type Parser,
  reader,
  readOrNull,
  shape,
  string,
  tagged,
  that,
  whole,
  withOptional,
} from '../../domain/shared/schema';
import type { BoardSummary, SecretsAnswer, ViewAnswer } from './BoardGateway';
import { decodeFog } from './fogCodec';
import { MAP_SCHEMA_VERSION, migrateMapData } from './mapCodec';

const cover: Parser<TokenCover> = filled(
  { portrait: null },
  shape({ label: string, side: literal(...COVER_SIDES), portrait: nullable(string) }),
);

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
  light: nullable(that(isObject)),
  visibleToParty: boolean,
  hidden: boolean,
  noticeDc: nullable(integer),
  hpCurrent: nullable(integer),
  hpMax: nullable(integer),
  hpState: nullable(literal(...HP_STATES)),
  bars: that(isTokenBars),
  borderColor: nullable(that(isHexColor)),
  conditions: that(isConditionList),
  exhaustion: that(isExhaustion),
  deathSaves: that(isDeathSaves),
  portraitAssetId: nullable(string),
  defaultPortrait: nullable(string),
  copyOf: nullable(string),
  cover: nullable(cover),
});

/** Every field a function from before it leaves out reads as none. */
const token: Parser<BoardToken> = filled(
  {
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
  },
  tokenShape,
);

const version = integer;
const tokens = list(token);

export const moveAnswerFromJson = reader(shape({ version, cost: integer, tokens }));

export const placeAnswerFromJson = reader(shape({ version, tokenId: string, tokens }));

/** The answer of several tokens placed or copied at once. */
export const tokensMadeFromJson = reader(shape({ version, tokenIds: list(string), tokens }));

export const tokensAnswerFromJson = reader(shape({ version, tokens }));

export const doorAnswerFromJson = reader(
  shape({
    version,
    edge: shape({ axis: literal('horizontal', 'vertical'), index: integer }),
    state: literal('open', 'closed', 'locked'),
  }),
);

export const searchAnswerFromJson = reader(
  withOptional(shape({ version, total: integer, natural: integer, found: boolean }), {
    replayed: boolean,
  }),
);

/** The cells of the route of a patrol, in order. */
export const routeAnswerFromJson = reader(
  fields({ route: list(shape({ x: integer, y: integer })) }),
);

const newVersion = whole(1, Number.POSITIVE_INFINITY);

/** The answer of a fog stroke, or of a press that sets the townsfolk walking. */
export const fogAnswerFromJson = reader(fields({ version: newVersion }));

export const edgesAnswerFromJson = reader(
  fields({ version: newVersion, changed: whole(0, Number.POSITIVE_INFINITY) }),
);

const viewAnswer = shape({
  version: integer,
  viewer: string,
  map: that(isObject),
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

export const createdBoardFromJson = reader(shape({ boardId: string, version }));

export const activatedBoardFromJson = reader(shape({ boardId: string }));

export const wentToMapFromJson = reader(
  fields({ boardId: string, created: (value) => value === true }),
);

/** An older function does not send how many are elsewhere: it reads as none. */
export const transferredGroupFromJson = reader(
  filled(
    { elsewhere: 0 },
    shape({ fromBoardId: string, moved: integer, version, elsewhere: integer }),
  ),
);

export const gatheredPartyFromJson = reader(shape({ placed: integer, version }));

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

/** The answer of a secrets request, or null if it is not exactly one of its two views. */
export const secretsAnswerFromJson = reader(secretsAnswer);
