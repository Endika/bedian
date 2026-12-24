// Generated from src/server/turn/turnPorts.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { GmMode } from '../../domain/campaign/tableSettings.ts';
import type { TurnLine } from '../ai/gmPorts.ts';
import type { EventActor } from '../gamelog/ports.ts';

/** Who the lines of a step are written as: the AI game master, or the companion that acts. */
export type StepActor = Exclude<EventActor, { kind: 'person' }>;

/** A line a step adds to the record when it is done, always for everybody at the table. */
export type StepEvent = { actor: StepActor } & (
  | { kind: 'narration'; body: { text: string } }
  | { kind: 'speech'; body: { tokenId: string; name: string; text: string } }
);

/** The modes in which the AI plays the game master's step. */
export type AiGmMode = Exclude<GmMode, 'humano'>;

/**
 * What a step of a combat is: `foe` (the game master plays a slot of its own), `answer` (the game master answers the
 * person whose turn it is), `companion` (an AI companion plays its slot) or `close` (the turn is over and only has to
 * be passed on: no model is called).
 */
export type CombatStepKind = 'foe' | 'answer' | 'companion' | 'close';

/** The turn of the combat a step was handed out in. */
export type ClaimedCombat = {
  combatId: string;
  round: number;
  position: number;
  kind: CombatStepKind;
};

/** The step the database has handed out, and the lease that only its holder may finish or fail. */
export type TurnClaim = {
  round: number;
  leaseId: string;
  attempt: number;
  /** Whose budget pays and whose seat the tools act from. */
  ownerId: string;
  gmMode: AiGmMode;
  /** Present for a step of a combat: what it is for, which decides how it is played before `step` does. */
  combat?: ClaimedCombat | undefined;
} & ({ step: 'gm'; answeringUpto: number } | { step: 'companion'; seatId: string });

export type StepFailure =
  'unavailable' | 'timeout' | 'invalid_reply' | 'out_of_budget' | 'no_board' | 'not_configured';

/** Where the round is, as far as it says who works next and when. */
export type TurnPosition = {
  phase: 'players' | 'gm' | 'companions';
  gmStep: 'ai' | 'review' | 'person' | null;
  /** Milliseconds since the epoch of the retry the round waits for; 0 if it waits for none. */
  retryAt: number;
  /** Whether a step is being worked on. */
  busy: boolean;
};

export type TurnStore = {
  /** The next step to do, or null if there is none, somebody else holds it, or it waits for a retry. */
  claim(campaignId: string, leaseSeconds: number): Promise<TurnClaim | null>;
  /** Adds the events and the proposal of a step to the round; null if the lease is no longer the one held. */
  finish(
    campaignId: string,
    leaseId: string,
    events: readonly StepEvent[],
    proposalId: string | null,
  ): Promise<TurnPosition | null>;
  /** Records the failure of a step; null if the lease is no longer the one held. */
  fail(
    campaignId: string,
    leaseId: string,
    error: StepFailure,
    retryable: boolean,
  ): Promise<TurnPosition | null>;
  position(campaignId: string): Promise<TurnPosition | null>;
  /** The board the table plays on, or null if it has none. */
  activeBoard(campaignId: string): Promise<string | null>;
  /** The character that the AI seat plays, or null if it has none. */
  companionOf(seatId: string): Promise<string | null>;
};

export type RoundLogQuery = {
  campaignId: string;
  /** The last event the step may read; null for all there are. */
  upTo: number | null;
  /** Whether what only the game master sees is read too. */
  withGm: boolean;
};

export type RoundLog = {
  /** The last lines of the table, oldest first, as the model reads them. */
  recent(query: RoundLogQuery): Promise<TurnLine[]>;
};

export type StoryLog = {
  /** Whether the story has begun: the game master told something, or a person acted or spoke in character. */
  begun(campaignId: string): Promise<boolean>;
  /** The last time the story asked for the map of a place, or null when it never has. */
  mapAsked(campaignId: string): Promise<number | null>;
};
