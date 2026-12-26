// Generated from src/domain/board/BoardToken.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Allegiance } from '../mechanics/MovementPolicy.ts';
import type { MapToken, SizeCategory, TokenSide } from './GridMap.ts';
import { type HpState, hpStateOf } from './hitPoints.ts';
import { shownBars, type TokenBars } from './tokenBars.ts';
import { type DeathSaves, NO_CONDITIONS, shownDeathSaves } from './tokenConditions.ts';

/** The database enforces it too. */
export const MAX_BOARD_TOKENS = 300;

/** What the body of the request has room for. */
export const MAX_PASTED_TOKENS = 40;

/** The database enforces it too. */
export const MAX_SPEED_FEET = 1000;

export const MAX_COPIES = 8;

/** The walking speed of a Medium creature in the SRD. */
export const DEFAULT_SPEED_FEET = 30;

/** The length limit is the database's. */
export const isMonsterId = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 60 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value);

export const COVER_SIDES = ['foe', 'neutral'] as const;

export type TokenCover = {
  label: string;
  side: (typeof COVER_SIDES)[number];
  portrait: string | null;
};

/** The live position lives here, not in the map. */
export type BoardToken = {
  id: string;
  side: TokenSide;
  /** Null when the game master moves it. */
  ownerId: string | null;
  characterId: string | null;
  x: number;
  y: number;
  size: number;
  category: SizeCategory;
  label: string;
  /** Bestiary slug, null for a generic token. Only the game master and the server know it. */
  monsterId: string | null;
  /** Only for a token of the ambient side. */
  ambientScript: string | null;
  speedFeet: number;
  /** 0 when it cannot see in the dark. */
  darkvisionFeet: number;
  light: Readonly<Record<string, unknown>> | null;
  /** The server decides it, never the client. */
  visibleToParty: boolean;
  hidden: boolean;
  /**
   * For the party to notice it while hidden. Null when nobody can, as when its time has not come.
   * Players are always told null.
   */
  noticeDc: number | null;
  /** Null when it has none to count. Players read it only for the party. */
  hpCurrent: number | null;
  /** Null exactly when `hpCurrent` is. Players read it only for the party. */
  hpMax: number | null;
  /**
   * All players are told of anyone but the party, for whom it is null; also null without hit
   * points.
   */
  hpState: HpState | null;
  /** Players read only those shown to the table, and the owner of the token all of its own. */
  bars: TokenBars;
  /** `#rrggbb`, or null for the colour of the side. */
  borderColor: string | null;
  /** Rule profile ids. Players read them for every token they are shown. */
  conditions: readonly string[];
  exhaustion: number;
  /** Only the token of a character uses them. Players read only those of the party. */
  deathSaves: DeathSaves;
  /**
   * The character holds it; the token only reads it. Players are told null of a disguised token,
   * whose portrait would give it away.
   */
  portraitAssetId: string | null;
  /**
   * File name of its character's stock portrait, used when it has no portrait of its own. Players
   * read the cover's on a disguised token.
   */
  defaultPortrait: string | null;
  /**
   * The token this one is an illusory copy of. Only the game master and the server know it: players
   * are told null, so a copy reads like the real one.
   */
  copyOf: string | null;
  /**
   * What the group is shown instead of `label` and `side`, which hold the truth. Only the game
   * master and the server know it (`shownToPlayers`).
   */
  cover: TokenCover | null;
};

export const shownFace = (token: BoardToken): { label: string; side: TokenSide } =>
  token.cover
    ? { label: token.cover.label, side: token.cover.side }
    : { label: token.label, side: token.side };

/** A copy looks at nothing. */
export const looksForParty = (token: BoardToken): boolean =>
  token.side === 'party' && token.copyOf === null;

const shownHitPoints = (token: BoardToken): Pick<BoardToken, 'hpCurrent' | 'hpMax' | 'hpState'> => {
  const { hpCurrent, hpMax } = token;
  if (token.side === 'party') return { hpCurrent, hpMax, hpState: null };
  return {
    hpCurrent: null,
    hpMax: null,
    hpState: hpCurrent === null || hpMax === null ? null : hpStateOf(hpCurrent, hpMax),
  };
};

/**
 * The token as a player may read it: nothing that tells a copy from its original or a disguised
 * creature from what it poses as, nor how hard it was to notice. `viewer` is the person carrying
 * the token (null when not a person), who reads all its bars.
 */
export const shownToPlayers = (token: BoardToken, viewer: string | null): BoardToken => ({
  ...token,
  ...shownFace(token),
  ...shownHitPoints(token),
  bars: shownBars(token.bars, viewer !== null && token.ownerId === viewer),
  portraitAssetId: token.cover ? null : token.portraitAssetId,
  defaultPortrait: token.cover ? token.cover.portrait : token.defaultPortrait,
  conditions: token.cover ? NO_CONDITIONS : token.conditions,
  exhaustion: token.cover ? 0 : token.exhaustion,
  deathSaves: shownDeathSaves(token.deathSaves, token.side === 'party'),
  copyOf: null,
  cover: null,
  monsterId: null,
  noticeDc: null,
});

export const isScenery = (token: Pick<BoardToken, 'side' | 'ambientScript'>): boolean =>
  token.side === 'ambient' && token.ambientScript === null;

export const isWatched = (token: Pick<BoardToken, 'side' | 'ambientScript'>): boolean =>
  token.side !== 'party' && !isScenery(token);

/**
 * The party and unhidden scenery are always shown; anything else must be unhidden and in sight of
 * the party. The `tokens` policy of the database says the same.
 */
export const isShownToPlayers = (token: BoardToken): boolean =>
  token.side === 'party' || (!token.hidden && (!isWatched(token) || token.visibleToParty));

/**
 * Whom the game master may give a voice: never a player character, companion or scenery, nor a
 * creature that cannot speak. `speaks` is null when the token is no known creature, which may
 * speak.
 */
export const mayBeVoiced = (token: BoardToken, speaks: boolean | null): boolean =>
  isWatched(token) && token.visibleToParty && !token.hidden && speaks !== false;

export const allegianceOf = (side: TokenSide): Allegiance => (side === 'foe' ? 'foe' : 'party');

const KIND_OF_SIDE = { party: 'player', foe: 'monster', neutral: 'npc', ambient: 'npc' } as const;

export const toMapToken = (token: BoardToken): MapToken => ({
  id: token.id,
  x: token.x,
  y: token.y,
  size: token.size,
  category: token.category,
  label: token.label,
  kind: KIND_OF_SIDE[token.side],
  side: token.side,
  hidden: token.hidden,
  monsterId: null,
  ownerId: token.ownerId,
  borderColor: token.borderColor,
  portraitAssetId: token.portraitAssetId,
  defaultPortrait: token.defaultPortrait,
});
