// Generated from src/domain/board/BoardToken.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Allegiance } from '../mechanics/MovementPolicy.ts';
import type { MapToken, SizeCategory, TokenSide } from './GridMap.ts';

/** The most tokens a board holds, as the database allows. */
export const MAX_BOARD_TOKENS = 300;

/** The most tokens one paste puts on a board: what the body of the request has room for. */
export const MAX_PASTED_TOKENS = 40;

/** The most feet a token may move in one go, as the database allows. */
export const MAX_SPEED_FEET = 1000;

/** The speed of a token made without one: the walking speed of a medium creature in the SRD. */
export const DEFAULT_SPEED_FEET = 30;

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
};

/**
 * Whether players are shown the token. The party and the scenery are always theirs to see, unless the
 * game master hid the scenery; anything else must be in sight of the party and not hidden. The
 * `tokens` policy of the database says the same.
 */
export const isShownToPlayers = (token: BoardToken): boolean =>
  token.side === 'party' || (!token.hidden && (token.side === 'ambient' || token.visibleToParty));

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
});
