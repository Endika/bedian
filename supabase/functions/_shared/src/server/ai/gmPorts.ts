// Generated from src/server/ai/gmPorts.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { PriceTable, TokenUsage } from '../../domain/ai/CostLedger.ts';
import type { GmMode } from '../../domain/campaign/tableSettings.ts';
import type { BoardReader, CampaignRoles } from '../board/ports.ts';
import type { BudgetLimits } from './budget.ts';
import type { Clock, SpendReserver } from './ports.ts';

/*
 * The server may not import the application layer, so the shapes it shares with `src/application/ai`
 * are declared here and the function wires the real validators in. A test checks that they fit.
 */

export type ContextBlock = {
  kind: 'rules' | 'scene' | 'turns';
  content: string;
  cacheable: boolean;
};

/** Who the model plays in a turn: the game master reads the dossier, a companion is one of the party. */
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
        /** How a text reply was read, as a code with no text of the model; logged. */
        read?: string;
        toolCalls: RawToolCall[];
        usage: TokenUsage & { model: string };
      };
    }
  | { ok: false; error: AiErrorCode };

/** What the model is given: the context, and the catalogue of tools it may call. */
export type GameMasterPort<Tool> = {
  takeTurn(request: {
    role: TurnRole;
    context: readonly ContextBlock[];
    tools: readonly Tool[];
  }): Promise<GameMasterAnswer>;
};

/** The scene a turn is played in: what the model reads and who may speak. */
export type GmScene = {
  blocks: readonly ContextBlock[];
  speakerIds: readonly string[];
  /** The hidden tokens the model may speak for once it has revealed them. */
  hiddenSpeakerIds?: readonly string[];
  /** The tokens out of the party's sight that the model may speak for once a move brings them into it. */
  unseenSpeakerIds?: readonly string[];
  /** The names of the tokens the model reads about, by id. */
  names?: Readonly<Record<string, string>>;
  /** Who runs the table; only the AI's turn is played here. */
  gmMode: GmMode;
  /** Set when the mode of the table lets no foe strike a character who lies at 0 hit points. */
  sparesFallen?: boolean;
};

/**
 * One line of what was said or done at the table, as the model reads it. `written` is set for the words a person typed,
 * which tell who typed them: they are read as a quote, never as something that happened.
 */
export type TurnLine = { author: string; text: string; written?: Written };

export type Written = 'player' | 'aside' | 'owner';

export type SceneSource = {
  /** The scene of the board for this turn, or null if there is none to play. */
  load(request: {
    campaignId: string;
    boardId: string;
    userId: string;
    input: string | null;
    /** The recent turns to show instead of the ones `input` makes. */
    turns?: readonly TurnLine[];
  }): Promise<GmScene | null>;
};

export type TurnLimits = {
  /** The most model calls in one turn. */
  maxSteps: number;
  /** The most tool calls that are run from one answer; the rest are refused, not run. */
  maxCallsPerStep: number;
  /** No new model call starts once this many milliseconds have passed since the turn began. */
  timeBudgetMs: number;
  /** What one call is expected to cost, in micro-USD, for the budget check before it. */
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
  /** Books the spend of each model call before it is made. */
  reserver: SpendReserver;
  clock: Clock;
  budget: BudgetLimits;
  limits: TurnLimits;
  /** Defaults to the committed price list. */
  prices?: PriceTable;
  /** Called with a short fixed code, never with text from a person or a model. */
  log(code: string): void;
};
