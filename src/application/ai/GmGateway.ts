import type { NarrationBlock, SpokeEvent } from './narration';
import type { BudgetScope } from './TextModel';

export type GmError =
  | 'invalid_request'
  | 'not_found'
  | 'human_gm'
  | 'out_of_budget'
  | 'unavailable'
  | 'invalid_reply'
  | 'timeout'
  | 'not_configured'
  | 'bridge_down'
  | 'network'
  | 'unknown';

export type GmFailure = {
  ok: false;
  error: GmError;
  /** Which spend cap was hit, with `out_of_budget`, when the server says. */
  scope?: BudgetScope;
};

export type GmResult<T> = { ok: true; value: T } | GmFailure;

export type GmTurnRequest = {
  campaignId: string;
  boardId: string;
  /** What the person said or did to prompt the turn; omitted for a turn that just goes on. */
  input?: string;
};

/** A companion's turn: the id is that of its character, which sits in an AI seat of the campaign. */
export type CompanionTurnRequest = GmTurnRequest & { companionId: string };

export type GmToolData = Readonly<Record<string, string | number | boolean | null>>;

/** What one tool call came to: a short code when it failed, never the model's own words. */
export type GmToolReport =
  | { id: string; name: string | null; ok: true; data: GmToolData }
  | { id: string; name: string | null; ok: false; code: string; data: GmToolData };

/** Why the turn ended: it is finished, or one of its bounds or a failure cut it short. */
export type GmStop =
  | 'done'
  | 'max_steps'
  | 'time_budget'
  | 'unavailable'
  | 'out_of_budget'
  | 'invalid_reply'
  | 'timeout';

export type GmTurnAnswer = {
  /** Always the AI: a person at the game master's seat does not go through this function. */
  actor: 'ia';
  steps: number;
  stop: GmStop;
  blocks: NarrationBlock[];
  /** The server refused the narration of some step as invalid; with no blocks, the AI did not choose to say nothing. */
  refused: boolean;
  spoke: SpokeEvent[];
  tools: GmToolReport[];
};

/** The turns are played on the server; the screen asks for them and shows what came back. */
export type GmGateway = {
  takeTurn(request: GmTurnRequest): Promise<GmResult<GmTurnAnswer>>;
  /** One turn of an AI companion; only the game master of the campaign may ask. */
  takeCompanionTurn(request: CompanionTurnRequest): Promise<GmResult<GmTurnAnswer>>;
};
