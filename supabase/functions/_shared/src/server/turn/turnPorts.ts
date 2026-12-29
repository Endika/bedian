// Generated from src/server/turn/turnPorts.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { GmMode } from '../../domain/campaign/tableSettings.ts';
import type { TurnLine } from '../ai/gmPorts.ts';
import type { GmProgress } from '../ai/gmProgress.ts';
import type { EventActor } from '../gamelog/ports.ts';

export type StepActor = Exclude<EventActor, { kind: 'person' }>;

/** Always for everybody at the table. */
export type StepEvent = { actor: StepActor } & (
  | { kind: 'narration'; body: { text: string } }
  | { kind: 'speech'; body: { tokenId: string; name: string; text: string } }
);

export type AiGmMode = Exclude<GmMode, 'humano'>;

/** `close`: the turn is only passed, with no model. */
export type CombatStepKind = 'foe' | 'answer' | 'companion' | 'close';

export type ClaimedCombat = {
  combatId: string;
  round: number;
  position: number;
  kind: CombatStepKind;
};

/** Only the lease holder may finish or fail it. */
export type TurnClaim = {
  round: number;
  leaseId: string;
  attempt: number;
  /** `ownerId` pays the budget and is who the tools act as. */
  ownerId: string;
  gmMode: AiGmMode;
  /** Set for a step of a combat, and decides how it is played before `step` does. */
  combat?: ClaimedCombat | undefined;
} & ({ step: 'gm'; answeringUpto: number } | { step: 'companion'; seatId: string });

export type StepFailure =
  'unavailable' | 'timeout' | 'invalid_reply' | 'out_of_budget' | 'no_board' | 'not_configured';

export type TurnPosition = {
  phase: 'players' | 'gm' | 'companions';
  gmStep: 'ai' | 'review' | 'person' | null;
  /** Epoch milliseconds; 0 if waiting for none. */
  retryAt: number;
  busy: boolean;
};

export type TurnStore = {
  /** Null if none, held by another, or waiting for a retry. */
  claim(campaignId: string, leaseSeconds: number): Promise<TurnClaim | null>;
  /** Null if the lease is no longer held. */
  finish(
    campaignId: string,
    leaseId: string,
    events: readonly StepEvent[],
    proposalId: string | null,
  ): Promise<TurnPosition | null>;
  /** Null if the lease is no longer held. */
  fail(
    campaignId: string,
    leaseId: string,
    error: StepFailure,
    retryable: boolean,
  ): Promise<TurnPosition | null>;
  /** For the table to see; nothing changes if the lease is no longer held. */
  progress(campaignId: string, leaseId: string, progress: GmProgress): Promise<void>;
  position(campaignId: string): Promise<TurnPosition | null>;
  /** Null if none. */
  activeBoard(campaignId: string): Promise<string | null>;
  /** Null if none. */
  companionOf(seatId: string): Promise<string | null>;
};

export type RoundLogQuery = {
  campaignId: string;
  /** Null for all there are. */
  upTo: number | null;
  withGm: boolean;
};

export type RoundLog = {
  /** Oldest first, as the model reads them. */
  recent(query: RoundLogQuery): Promise<TurnLine[]>;
};

export type StoryLog = {
  /** Something the GM told, or a person acted or spoke in character. */
  begun(campaignId: string): Promise<boolean>;
  /** Null when it never has. */
  mapAsked(campaignId: string): Promise<number | null>;
};
