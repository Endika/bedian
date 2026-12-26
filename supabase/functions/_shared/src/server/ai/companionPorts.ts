// Generated from src/server/ai/companionPorts.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { ContextBlock, TurnLine } from './gmPorts.ts';

/** The one character a companion plays, as it exists on the board. */
export type CompanionSelf = {
  tokenId: string;
  characterId: string;
  /** The ids of the cantrips of its sheet, which it uses without casting them first. */
  cantrips?: readonly string[];
};

export type CompanionScene = CompanionSelf & {
  blocks: readonly ContextBlock[];
  /** The names of the tokens the companion reads about, by id. */
  names?: Readonly<Record<string, string>>;
};

export type CompanionSceneSource = {
  /**
   * What the companion reads, or null if the campaign has no such companion on this board. The
   * `blocks` must be built from the board as the player sees it, never from what only the game master
   * knows, plus the sheet and the personality of the companion: the code cannot tell a secret from
   * a clue once it is text.
   */
  load(request: {
    userId: string;
    campaignId: string;
    boardId: string;
    companionId: string;
    /** What the person said or did to prompt the turn, or null for a turn that just goes on. */
    input: string | null;
    /** The recent turns to show instead of the ones `input` makes. */
    turns?: readonly TurnLine[];
  }): Promise<CompanionScene | null>;
};
