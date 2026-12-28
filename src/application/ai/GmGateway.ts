import type { AiAllowance } from '../../domain/ai/allowance';
import type { NarrationBlock, SpokeEvent } from './narration';
import type { BudgetScope } from './TextModel';

export type GmError =
  | 'invalid_request'
  | 'not_found'
  | 'human_gm'
  | 'already_begun'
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
  scope?: BudgetScope;
};

export type GmResult<T> = { ok: true; value: T } | GmFailure;

export type GmTurnRequest = {
  campaignId: string;
  boardId: string;
  input?: string;
};

export type GmToolData = Readonly<Record<string, string | number | boolean | null>>;

export type GmToolReport =
  | { id: string; name: string | null; ok: true; data: GmToolData }
  | { id: string; name: string | null; ok: false; code: string; data: GmToolData };

export type GmStop =
  | 'done'
  | 'max_steps'
  | 'time_budget'
  | 'unavailable'
  | 'out_of_budget'
  | 'invalid_reply'
  | 'timeout';

export type GmTurnAnswer = {
  /** A person at the game master's seat does not go through this function. */
  actor: 'ia';
  steps: number;
  stop: GmStop;
  blocks: NarrationBlock[];
  /** With no blocks, the AI did not choose to say nothing. */
  refused: boolean;
  spoke: SpokeEvent[];
  tools: GmToolReport[];
};

export type StoryOpened = { narrated: number };

export type GmGateway = {
  takeTurn(request: GmTurnRequest): Promise<GmResult<GmTurnAnswer>>;
  openStory(campaignId: string): Promise<GmResult<StoryOpened>>;
  /** How much of the AI the person has spent today. */
  allowance(): Promise<GmResult<AiAllowance>>;
  tellArrival(campaignId: string, request: number): Promise<GmResult<StoryOpened>>;
};
