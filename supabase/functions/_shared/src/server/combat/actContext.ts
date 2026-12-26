// Generated from src/server/combat/actContext.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { BoardRole } from '../board/playerView.ts';
import type { EventActor } from '../gamelog/ports.ts';
import type { CombatRollFailure, RollDice } from './combatRoller.ts';
import type { CombatEvent, Fighters, SheetChange, SpentChange, TokenChange } from './ports.ts';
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
  | CombatRollFailure;

/** Everything one act does, to be written in one step: what changes, what it spends, the lines, and what the person is told. */
export type Plan<Result> = {
  tokens: TokenChange[];
  sheets: SheetChange[];
  spent: SpentChange[];
  events: CombatEvent[];
  result: Result;
};

export type PlanReply<Result> = { ok: true; plan: Plan<Result> } | { ok: false; error: ActError };

/** What an act is worked out with: the combat as it is now, who acts, and the means to roll and to name the lines. */
export type ActContext = {
  role: BoardRole;
  /** Whom the lines are written as. */
  actor: EventActor;
  state: State;
  /** The creature of the turn that acts. */
  member: Member;
  policy: CombatPolicy;
  fighters: Fighters;
  /** Rolls as the owner of the campaign, under the next key of the action. */
  roll: RollDice;
  /** The next id of the action: the same every time the action is made. */
  nextId(): Promise<string>;
};

/** Whether who acts may bring an effect that no list has: the game master, and a companion with its own spells. */
export const mayMakeUp = ({ role, actor }: Pick<ActContext, 'role' | 'actor'>): boolean =>
  role === 'gm' || actor.kind === 'companion';
