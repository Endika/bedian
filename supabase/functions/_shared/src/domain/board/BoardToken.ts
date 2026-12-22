// Generated from src/domain/board/BoardToken.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Allegiance } from '../mechanics/MovementPolicy.ts';
import type { MapToken, SizeCategory, TokenSide } from './GridMap.ts';
import { type HpState, hpStateOf } from './hitPoints.ts';
import { shownBars, type TokenBars } from './tokenBars.ts';
import { type DeathSaves, NO_CONDITIONS, shownDeathSaves } from './tokenConditions.ts';

/** The most tokens a board holds, as the database allows. */
export const MAX_BOARD_TOKENS = 300;

/** The most tokens one paste puts on a board: what the body of the request has room for. */
export const MAX_PASTED_TOKENS = 40;

/** The most feet a token may move in one go, as the database allows. */
export const MAX_SPEED_FEET = 1000;

/** The most copies one request makes of a token. */
export const MAX_COPIES = 8;

/** The speed of a token made without one: the walking speed of a medium creature in the SRD. */
export const DEFAULT_SPEED_FEET = 30;

/** Whether `value` is the slug of a creature a token may remember: at most 60 characters, as the database allows. */
export const isMonsterId = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 60 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value);

/** The sides a disguise shows: the party and the scenery are what they are. */
export const COVER_SIDES = ['foe', 'neutral'] as const;

/** What the group is shown of a token that is something else: a name, a side and a stock portrait, or none. */
export type TokenCover = {
  label: string;
  side: (typeof COVER_SIDES)[number];
  portrait: string | null;
};

/** A piece on a board, as the table of tokens keeps it: the live position lives here, not in the map. */
export type BoardToken = {
  id: string;
  side: TokenSide;
  /** The person who moves it, or null when the game master does. */
  ownerId: string | null;
  characterId: string | null;
  x: number;
  y: number;
  size: number;
  category: SizeCategory;
  label: string;
  /** The slug of the bestiary creature the token was made from, or null for a generic token. Only the game master and the server know it. */
  monsterId: string | null;
  /** The slug of the ambient script of a background character, only for a token of the ambient side. */
  ambientScript: string | null;
  /** The most feet one move may cost. */
  speedFeet: number;
  /** How far it sees in the dark, in feet; 0 when it cannot. */
  darkvisionFeet: number;
  light: Readonly<Record<string, unknown>> | null;
  /** Whether the party currently sees it; the server decides, never the client. */
  visibleToParty: boolean;
  hidden: boolean;
  /**
   * How hard it is for the party to notice the token while it is hidden, or null when it is not to be noticed: `hidden`
   * also means that it is not yet time for the token, and then nobody finds it. Only the game master and the server know it:
   * players are told `null` (`shownToPlayers`).
   */
  noticeDc: number | null;
  /** What is left of its hit points, or null when it has none to count. Players read it only for the party. */
  hpCurrent: number | null;
  /** The most hit points it can have; null exactly when `hpCurrent` is. Players read it only for the party. */
  hpMax: number | null;
  /** How hurt it looks, which is all players are told of anyone but the party; null for everyone else and when it has no hit points. */
  hpState: HpState | null;
  /** The bars it carries besides its hit points. Players read only those that are shown to the table, and the owner of the token all of its own. */
  bars: TokenBars;
  /** The colour of its border as `#rrggbb`, or null for the colour of its side. */
  borderColor: string | null;
  /** The ids of the conditions it has, as the rule profile names them. Players read them of every token they are shown. */
  conditions: readonly string[];
  /** Its levels of exhaustion, 0 to 6. */
  exhaustion: number;
  /** Its death saving throws, which only the token of a character uses. Players read only those of the party. */
  deathSaves: DeathSaves;
  /**
   * The stored file of the portrait its character wears, or null for none: the character holds it, the token only
   * reads it. Players are told `null` of a disguised token, whose portrait would give it away.
   */
  portraitAssetId: string | null;
  /**
   * The stock portrait of its character, as the name of its file, for a token that has no portrait of its own; null for
   * a token that is no character or whose species has none. Players read the one of the cover of a disguised token.
   */
  defaultPortrait: string | null;
  /**
   * The token this one is an illusory copy of. Only the game master and the server know it: players
   * are told `null` of every token (`shownToPlayers`), so a copy reads like the real one.
   */
  copyOf: string | null;
  /**
   * What the group is shown instead of the `label` and `side` of the token, which are then the truth.
   * Only the game master and the server know it: players are told `null` and the cover as the
   * label and the side (`shownToPlayers`).
   */
  cover: TokenCover | null;
};

/** The label and the side the group sees of a token, whatever it really is. */
export const shownFace = (token: BoardToken): { label: string; side: TokenSide } =>
  token.cover
    ? { label: token.cover.label, side: token.cover.side }
    : { label: token.label, side: token.side };

/** Whether the token looks for the party: a token of the party that is no copy, as a copy looks at nothing. */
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
 * The token as a player may read it: nothing that tells a copy from the token it copies, nor what
 * creature it is (a disguise would give it away), nor how hard it was to notice, and the face of the cover where the token wears one.
 * Its hit points are numbers for the party and only a state for anyone else. Its bars are those shown to
 * the table, and all of them for `viewer`, the person who carries the token (null when it is not a person).
 * A disguised token wears the portrait of the disguise and shows no condition nor exhaustion: the disguise tells nothing of the
 * creature under it. Its death saves are told only for the party.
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

/** A token of the ambient side with no script: the scenery, which is not a person and stays where it is put. */
export const isScenery = (token: Pick<BoardToken, 'side' | 'ambientScript'>): boolean =>
  token.side === 'ambient' && token.ambientScript === null;

/**
 * Whether the sight of the party decides what players are shown of the token: every foe and neutral,
 * and the townsfolk, the ambient tokens that carry a script. The party and the scenery are not watched.
 */
export const isWatched = (token: Pick<BoardToken, 'side' | 'ambientScript'>): boolean =>
  token.side !== 'party' && !isScenery(token);

/**
 * Whether players are shown the token. The party and the scenery are always theirs to see, unless the
 * game master hid the scenery; anything else must be in sight of the party and not hidden. The
 * `tokens` policy of the database says the same.
 */
export const isShownToPlayers = (token: BoardToken): boolean =>
  token.side === 'party' || (!token.hidden && (!isWatched(token) || token.visibleToParty));

/**
 * Whom the game master may give a voice: what the party sees, never a player character or a companion,
 * nor the scenery, and never a creature that cannot speak. `speaks` is whether the creature the token is made from can,
 * or null when the token is no known creature, which may speak.
 */
export const mayBeVoiced = (token: BoardToken, speaks: boolean | null): boolean =>
  isWatched(token) && token.visibleToParty && !token.hidden && speaks !== false;

/** Only foes are hostile to the party: the rest can be walked through like allies. */
export const allegianceOf = (side: TokenSide): Allegiance => (side === 'foe' ? 'foe' : 'party');

const KIND_OF_SIDE = { party: 'player', foe: 'monster', neutral: 'npc', ambient: 'npc' } as const;

/** The token as the movement rules read it. */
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
