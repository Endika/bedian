// Generated from src/server/board/boardBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { MAX_ROUTE_POINTS } from '../../domain/ambient/patrolRoute.ts';
import { isTownspersonId } from '../../domain/ambient/Town.ts';
import {
  COVER_SIDES,
  isMonsterId,
  MAX_COPIES,
  MAX_PASTED_TOKENS,
  MAX_SPEED_FEET,
} from '../../domain/board/BoardToken.ts';
import { cleanBoardName } from '../../domain/board/boardName.ts';
import type { EdgeChange } from '../../domain/board/edgeChanges.ts';
import type { Cell } from '../../domain/board/edges.ts';
import { MAX_FOG_CELLS } from '../../domain/board/fog/brush.ts';
import {
  type Edge,
  MAX_ID_LENGTH,
  SIZE_CATEGORIES,
  type SizeCategory,
  TOKEN_SIDES,
  type TokenSide,
} from '../../domain/board/GridMap.ts';
import { isTokenHp } from '../../domain/board/hitPoints.ts';
import { isPeoplePortrait } from '../../domain/board/peoplePortraits.ts';
import { isDc } from '../../domain/board/secrets/hidingCreatures.ts';
import { isTokenBars } from '../../domain/board/tokenBars.ts';
import { isConditionList, isExhaustion } from '../../domain/board/tokenConditions.ts';
import { cleanTokenLabel } from '../../domain/board/tokenLabel.ts';
import { isHexColor } from '../../domain/shared/hexColor.ts';
import {
  between,
  boolean,
  cleaned,
  distinct,
  fields,
  integer,
  isObject,
  literal,
  Mismatch,
  mapped,
  nullable,
  optional,
  orNone,
  type Parser,
  reader,
  string,
  that,
  where,
  whole,
} from '../../domain/shared/schema.ts';
import { type Body, uuid, viewer } from '../body.ts';

/** A move longer than this is no move: 1 000 feet of speed at 5 feet a cell is 200 cells. */
export const MAX_PATH_STEPS = 200;
/** The most edges one request may change: a stroke of walls across a whole map is far fewer. */
export const MAX_EDGE_CHANGES = 200;
const MAX_COORDINATE = 10_000;

const version = whole(1, 2 ** 31 - 1);
const coordinate = whole(-MAX_COORDINATE, MAX_COORDINATE);
const cell: Parser<Cell> = fields({ x: coordinate, y: coordinate });

const onBoard = { boardId: uuid, version };
const onToken = { ...onBoard, tokenId: uuid };

/** `free` puts the token on the last cell of the path, whatever lies between; a sender that does not know it asks for a walk. */
export const parseMoveBody = reader(
  fields({
    ...onToken,
    path: between(1, MAX_PATH_STEPS, cell),
    free: (value) => value === true,
  }),
);

/** The key of the attempt, which asking again with repeats. */
export const parseSearchBody = reader(fields({ boardId: uuid, tokenId: uuid, requestKey: uuid }));
export type SearchBody = Body<typeof parseSearchBody>;

const edge = fields({ axis: literal('horizontal', 'vertical'), index: integer });

export const parseDoorBody = reader(
  fields({ boardId: uuid, edge, action: literal('open', 'close', 'reveal', 'reveal_open') }),
);

export const parseViewBody = reader(
  mapped(fields({ boardId: uuid, as: viewer }), ({ boardId, as }) => ({ boardId, viewer: as })),
);

export const parseSecretsBody = reader(fields({ boardId: uuid, viewer }));

export const parseSecretActBody = reader(
  fields({
    boardId: uuid,
    zoneId: where(string, (id) => id.length >= 1 && id.length <= MAX_ID_LENGTH),
    action: literal('rearm', 'disarm', 'found', 'finish'),
  }),
);

export const parseCreateBody = reader(
  fields({ campaignId: uuid, mapId: uuid, name: cleaned(cleanBoardName) }),
);

export const parseGoToMapBody = reader(fields({ campaignId: uuid, mapId: uuid }));

/** The board the group goes to, the one it is on when the caller knows, and the tokens that are not of the party and go along. */
export const parseTransferBody = reader(
  fields({
    ...onBoard,
    fromBoardId: orNone(uuid),
    companionIds: optional(between(0, MAX_PASTED_TOKENS, string), []),
  }),
);

export const parseGatherBody = reader(fields(onBoard));

/** Asks for the townsfolk to walk. */
export const parseAmbientBody = reader(fields(onBoard));

export type NewToken = {
  label: string;
  side: TokenSide;
  category: SizeCategory;
  /** The slug of a script of the ambient library, only for a token of the ambient side. */
  ambientScript: string | null;
  /** The slug of the bestiary creature it is made from. */
  monsterId: string | null;
  x: number;
  y: number;
  speedFeet: number;
  hidden: boolean;
  /** How hard it is for the party to notice it while it hides, or null for one that nobody notices. */
  noticeDc: number | null;
  ownerId: string | null;
  /** The portrait of a person it is given to wear, or null for the face of what it is made from. */
  defaultPortrait: string | null;
  /** Its hit points: what is left and the most it can have, both null for a token with none to count. */
  hpCurrent: number | null;
  hpMax: number | null;
};

const castToken = fields({ characterId: uuid, x: coordinate, y: coordinate });

/** A token to make from a character cast at the table: the sheet says the rest, and the seat says who moves it. */
export type NewCastToken = ReturnType<typeof castToken>;

export type WantedToken = NewToken | NewCastToken;

export const isCastToken = (token: WantedToken): token is NewCastToken => 'characterId' in token;

export type HitPointsChange = { hpCurrent: number | null; hpMax: number | null };

/** The hit points of a body as `{ current, max }`, or none as null. */
const hitPoints: Parser<HitPointsChange> = (hp) => {
  if (hp === null) return { hpCurrent: null, hpMax: null };
  if (!isObject(hp) || !isTokenHp(hp.current, hp.max)) throw new Mismatch();
  return { hpCurrent: hp.current as number, hpMax: hp.max as number };
};

/**
 * A token to place. Only a token of the party has an owner, and it is never hidden nor hard to notice: players
 * always see it. Only one of the ambient side has a script: one of `scripts`, or somebody of a place of the campaign.
 */
const newToken = (scripts: ReadonlySet<string>): Parser<NewToken> =>
  mapped(
    where(
      fields({
        label: cleaned(cleanTokenLabel),
        side: literal(...TOKEN_SIDES),
        category: literal(...SIZE_CATEGORIES),
        ambientScript: orNone(
          where(string, (script) => scripts.has(script) || isTownspersonId(script)),
        ),
        monsterId: orNone(that(isMonsterId)),
        x: coordinate,
        y: coordinate,
        speedFeet: whole(0, MAX_SPEED_FEET),
        hidden: boolean,
        noticeDc: orNone(that(isDc)),
        ownerId: orNone(uuid),
        portrait: orNone(where(string, isPeoplePortrait)),
        hp: optional(hitPoints, { hpCurrent: null, hpMax: null }),
      }),
      ({ side, ownerId, hidden, noticeDc, ambientScript }) =>
        (side === 'party' ? !hidden && noticeDc === null : ownerId === null) &&
        (side === 'ambient' || ambientScript === null),
    ),
    ({ hp, portrait, ...token }) => ({ ...token, ...hp, defaultPortrait: portrait }),
  );

const wantedToken =
  (scripts: ReadonlySet<string>): Parser<WantedToken> =>
  (token) =>
    isObject(token) && 'characterId' in token ? castToken(token) : newToken(scripts)(token);

export const parsePlaceBody = (body: unknown, scripts: ReadonlySet<string>) =>
  reader(fields({ ...onBoard, token: wantedToken(scripts) }))(body);

/** Several tokens for one board, all or none. Those in `ignoring` are being cut from it, so they are not in the way. */
export const parsePlaceManyBody = (body: unknown, scripts: ReadonlySet<string>) =>
  reader(
    fields({
      ...onBoard,
      tokens: between(1, MAX_PASTED_TOKENS, wantedToken(scripts)),
      ignoring: optional(between(0, MAX_PASTED_TOKENS, uuid), []),
    }),
  )(body);

/** With no `route` it asks for the route of a patrol; with a list of cells it sets it, and with null it takes it away. */
export const parseRouteBody = reader(
  fields({
    boardId: uuid,
    tokenId: uuid,
    route: optional(nullable(between(0, MAX_ROUTE_POINTS, cell))),
  }),
);

export const parseRemoveBody = reader(fields(onToken));

export const parseCopyBody = reader(fields({ ...onToken, count: whole(1, MAX_COPIES) }));

/** Without a token it is every copy of the board. */
export const parseRemoveCopiesBody = reader(fields({ ...onBoard, tokenId: orNone(uuid) }));

/** The cover is the name, the side and the stock portrait, if any, that the group will see. */
export const parseDisguiseBody = (body: unknown, portraits: ReadonlySet<string>) =>
  reader(
    mapped(
      fields({
        ...onToken,
        label: cleaned(cleanTokenLabel),
        side: literal(...COVER_SIDES),
        portrait: orNone(where(string, (name) => portraits.has(name))),
      }),
      ({ label, side, portrait, ...token }) => ({ ...token, cover: { label, side, portrait } }),
    ),
  )(body);

export const parseActivateBody = reader(fields({ boardId: uuid }));

export const parseBarsBody = reader(fields({ ...onToken, bars: that(isTokenBars) }));

/** Null is the colour of its side. */
export const parseBorderBody = reader(fields({ ...onToken, color: nullable(that(isHexColor)) }));

/** How hard it is to notice a token: a number, null for none, or `'stealth'` for what its Stealth makes. */
export const parseNoticeDcBody = reader(
  fields({
    ...onToken,
    dc: nullable((dc) => (dc === 'stealth' ? dc : that(isDc)(dc))),
  }),
);

/** What to change of a token, at least one thing: what is left out stays as it is. The position and the speed are not changed this way. */
export const parsePatchBody = reader(
  where(
    fields({
      ...onToken,
      hidden: optional(boolean),
      side: optional(literal(...TOKEN_SIDES)),
      label: optional(cleaned(cleanTokenLabel)),
      /** A player of the campaign to give the token to, or null to take it from whoever has it. */
      ownerId: optional(nullable(uuid)),
      hp: optional(hitPoints),
      conditions: optional(distinct(that(isConditionList))),
      exhaustion: optional(that(isExhaustion)),
    }),
    ({ boardId: _board, version: _version, tokenId: _token, ...changes }) =>
      Object.values(changes).some((change) => change !== undefined),
  ),
);

const pair: Parser<Cell> = (value) => {
  const [x, y] = between(2, 2, coordinate)(value) as [number, number];
  return { x, y };
};

/** The cells come as `[x, y]` pairs. */
export const parseFogBody = reader(
  fields({
    boardId: uuid,
    cells: between(1, MAX_FOG_CELLS, pair),
    mode: literal('cover', 'reveal'),
  }),
);
export type FogBody = Body<typeof parseFogBody>;

/** What an edge is to become: only the two doors have a state. */
function edgeKind({ kind, state }: { kind: unknown; state: unknown }): Edge {
  if (kind === 'door' || kind === 'secretDoor') {
    return { kind, state: literal('closed', 'open', 'locked')(state) };
  }
  if (state !== undefined) throw new Mismatch();
  return { kind: literal('none', 'wall', 'window')(kind) };
}

const edgeChange: Parser<EdgeChange> = mapped(
  fields({ edge, kind: (kind) => kind, state: (state) => state }),
  ({ edge: address, ...become }) => ({ edge: address, to: edgeKind(become) }),
);

export const parseEdgesBody = reader(
  mapped(
    fields({
      ...onBoard,
      edges: distinct(
        between(1, MAX_EDGE_CHANGES, edgeChange),
        ({ edge: { axis, index } }) => `${axis}:${index}`,
      ),
    }),
    ({ edges: changes, ...board }) => ({ ...board, changes }),
  ),
);
