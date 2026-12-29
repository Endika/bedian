// Generated from src/server/combat/actContext.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from '../../domain/board/edges.ts';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { BoardRole } from '../board/playerView.ts';
import type { EventActor } from '../gamelog/ports.ts';
import type { CombatRollFailure, RollDice } from './combatRoller.ts';
import type {
  CastError,
  CombatEvent,
  Fighters,
  SheetChange,
  SpentChange,
  TokenChange,
} from './ports.ts';
import type { State } from './turnFlow.ts';
import type { Member } from './turnOrder.ts';

export type ActError =
  | 'invalid_request'
  | 'campaign_not_found'
  | 'no_combat'
  | 'token_not_found'
  | 'not_your_turn'
  | 'forbidden'
  | 'cannot_act'
  | 'nothing_left'
  | 'unknown_attack'
  | 'target_not_found'
  | 'invalid_target'
  | 'out_of_range'
  | 'no_line_of_sight'
  | 'turn_moved'
  | 'not_prone'
  | 'unknown_feature'
  | 'no_uses_left'
  | 'action_left'
  | 'already_active'
  | 'at_full_health'
  | 'not_poisoned'
  | 'too_big'
  | 'nobody_there'
  | 'friends_there'
  | 'no_room'
  | 'one_slot_a_turn'
  | CastError
  | CombatRollFailure;

/** Written in one step. */
export type Plan<Result> = {
  tokens: TokenChange[];
  sheets: SheetChange[];
  spent: SpentChange[];
  events: CombatEvent[];
  result: Result;
};

/** `from`: cells within its walk where it would not be refused for that. */
export type ActRefusal = { ok: false; error: ActError; from?: readonly Cell[] };

export type PlanReply<Result> = { ok: true; plan: Plan<Result> } | ActRefusal;

export type ActContext = {
  role: BoardRole;
  actor: EventActor;
  state: State;
  member: Member;
  policy: CombatPolicy;
  fighters: Fighters;
  /** Rolls as the campaign owner, under the action's next key. */
  roll: RollDice;
  /** The same every time the action is made. */
  nextId(): Promise<string>;
};

/** A companion only with its own spells. */
export const mayMakeUp = ({ role, actor }: Pick<ActContext, 'role' | 'actor'>): boolean =>
  role === 'gm' || actor.kind === 'companion';
