// Generated from src/infrastructure/supabase/tokenRow.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { SizeCategory, TokenSide } from '../../domain/board/GridMap.ts';

export type TokenRow = {
  id: string;
  side: TokenSide;
  owner_id: string | null;
  character_id: string | null;
  x: number;
  y: number;
  size: number;
  category: SizeCategory;
  label: string;
  ambient_script: string | null;
  speed_feet: number;
  darkvision_feet: number;
  light: Record<string, unknown> | null;
  visible_to_party: boolean;
  hidden: boolean;
};

/** The token a row of `public.tokens` stands for. */
export const toToken = (row: TokenRow): BoardToken => ({
  id: row.id,
  side: row.side,
  ownerId: row.owner_id,
  characterId: row.character_id,
  x: row.x,
  y: row.y,
  size: row.size,
  category: row.category,
  label: row.label,
  ambientScript: row.ambient_script,
  speedFeet: row.speed_feet,
  darkvisionFeet: row.darkvision_feet,
  light: row.light,
  visibleToParty: row.visible_to_party,
  hidden: row.hidden,
});

/** The row of `public.tokens` a token is stored as, without the board it belongs to. */
export const toTokenRow = (token: BoardToken): TokenRow => ({
  id: token.id,
  side: token.side,
  owner_id: token.ownerId,
  character_id: token.characterId,
  x: token.x,
  y: token.y,
  size: token.size,
  category: token.category,
  label: token.label,
  ambient_script: token.ambientScript,
  speed_feet: token.speedFeet,
  darkvision_feet: token.darkvisionFeet,
  light: token.light as TokenRow['light'],
  visible_to_party: token.visibleToParty,
  hidden: token.hidden,
});
