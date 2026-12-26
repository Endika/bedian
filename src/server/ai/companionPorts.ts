import type { ContextBlock, TurnLine } from './gmPorts';

export type CompanionSelf = {
  tokenId: string;
  characterId: string;
  /** Cantrips are used without casting them first. */
  cantrips?: readonly string[];
};

export type CompanionScene = CompanionSelf & {
  blocks: readonly ContextBlock[];
  /** By token id. */
  names?: Readonly<Record<string, string>>;
};

export type CompanionSceneSource = {
  /** `blocks` holds only what the player sees: in text, a secret cannot be told from a clue. */
  load(request: {
    userId: string;
    campaignId: string;
    boardId: string;
    companionId: string;
    /** Null for a turn that just goes on. */
    input: string | null;
    /** Shown instead of the turns `input` makes. */
    turns?: readonly TurnLine[];
  }): Promise<CompanionScene | null>;
};
