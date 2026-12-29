// Generated from src/server/ai/gmPorts.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { PriceTable, TokenUsage } from '../../domain/ai/CostLedger.ts';
import type { GmMode } from '../../domain/campaign/tableSettings.ts';
import type { BoardReader, CampaignRoles } from '../board/ports.ts';
import type { BudgetLimits } from './budget.ts';
import type { Clock, SpendReserver } from './ports.ts';

/* The server may not import the application layer, so shared shapes live here. */

export type ContextBlock = {
  kind: 'rules' | 'scene' | 'turns';
  content: string;
  cacheable: boolean;
};

/** Only the game master reads the dossier. */
export type TurnRole = 'gm' | 'companion';

export type RawToolCall = { id: string; name: string; arguments: unknown };

export type ToolCall = {
  id: string;
  name: string;
  args: Readonly<Record<string, string | number | boolean | string[]>>;
};

export type ToolCallVerdict =
  { ok: true; call: ToolCall } | { ok: false; callId: string; error: string };

export type NarrationBlock =
  { kind: 'narration'; text: string } | { kind: 'speech'; speakerId: string; text: string };

export type SpokeEvent = { type: 'Spoke'; speakerId: string; text: string };

export type NarrationVerdict =
  { ok: true; blocks: NarrationBlock[] } | { ok: false; error: string };

export type AiErrorCode = 'unavailable' | 'out_of_budget' | 'invalid_reply' | 'timeout';

export type GameMasterAnswer =
  | {
      ok: true;
      turn: {
        narration: unknown;
        /** How a text reply was read: a code with no model text, logged. */
        read?: string;
        toolCalls: RawToolCall[];
        usage: TokenUsage & { model: string };
      };
    }
  | { ok: false; error: AiErrorCode };

export type GameMasterPort<Tool> = {
  takeTurn(request: {
    role: TurnRole;
    context: readonly ContextBlock[];
    tools: readonly Tool[];
    mustTell?: boolean;
  }): Promise<GameMasterAnswer>;
};

export type GmScene = {
  blocks: readonly ContextBlock[];
  speakerIds: readonly string[];
  /** Hidden tokens the model may speak for once it has revealed them. */
  hiddenSpeakerIds?: readonly string[];
  /** Tokens out of sight that may speak once a move brings them into it. */
  unseenSpeakerIds?: readonly string[];
  /** By token id. */
  names?: Readonly<Record<string, string>>;
  /** Only the AI's turn is played here. */
  gmMode: GmMode;
  /** Foes may not strike a character at 0 hit points. */
  sparesFallen?: boolean;
};

/** `written`: typed by a person, so quoted to the model, never read as fact. */
export type TurnLine = { author: string; text: string; written?: Written };

export type Written = 'player' | 'aside' | 'owner';

export type SceneSource = {
  /** Null if there is no scene to play. */
  load(request: {
    campaignId: string;
    boardId: string;
    userId: string;
    input: string | null;
    /** Shown instead of the turns `input` makes. */
    turns?: readonly TurnLine[];
  }): Promise<GmScene | null>;
};

export type TurnLimits = {
  /** Model calls. */
  maxSteps: number;
  /** Tool calls past this in one answer are refused, not run. */
  maxCallsPerStep: number;
  /** No new model call starts after this. */
  timeBudgetMs: number;
  /** Per model call, checked against the budget before it. */
  estimateMicrousd: number;
};

export type GmTurnDeps<Tool extends { name: string }> = {
  gm: GameMasterPort<Tool>;
  tools: readonly Tool[];
  validateNarration(raw: unknown, speakerIds: readonly string[]): NarrationVerdict;
  spokeEvents(blocks: readonly NarrationBlock[]): SpokeEvent[];
  validateToolCall(call: RawToolCall, catalogue: readonly Tool[]): ToolCallVerdict;
  scenes: SceneSource;
  boards: BoardReader;
  roles: CampaignRoles;
  /** Books each model call's spend before it is made. */
  reserver: SpendReserver;
  clock: Clock;
  budget: BudgetLimits;
  limits: TurnLimits;
  prices?: PriceTable;
  /** Short fixed code, never text from a person or a model. */
  log(code: string): void;
};
