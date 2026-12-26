import { allegianceOf, type BoardToken, toMapToken } from '../../../domain/board/BoardToken';
import type { Cell } from '../../../domain/board/edges';
import { findPath } from '../../../domain/board/findPath';
import { occupantsFor } from '../../../domain/board/occupantsFor';
import type { CombatPolicy } from '../../../domain/mechanics/CombatPolicy';
import type { MovementPolicy } from '../../../domain/mechanics/MovementPolicy';
import type { Threat } from '../../combat/CombatGateway';
import { provokedBy } from '../../combat/provokedBy';
import type { ViewAnswer } from '../BoardGateway';

export type TurnMovement = {
  leftFeet: number;
  threats: readonly Threat[];
};

/** `left` is what is left of the combat turn. */
export type MovePlan =
  | { kind: 'stay' }
  | { kind: 'blocked' }
  | { kind: 'prone' }
  | { kind: 'far'; path: Cell[]; cost: number; left?: number }
  | { kind: 'go'; path: Cell[]; cost: number; free?: true; provokes?: string[] };

/**
 * Same map, tokens and speed the server judges with. In a combat turn the budget is what is left,
 * and a prone creature does not walk.
 */
export function planMove(
  view: ViewAnswer,
  token: BoardToken,
  goal: Cell,
  policy: MovementPolicy,
  turn: TurnMovement | null = null,
  rules: CombatPolicy | null = null,
): MovePlan {
  const feet = turn?.leftFeet ?? token.speedFeet;
  const map = { ...view.map, tokens: view.tokens.map(toMapToken) };
  const route = findPath(map, toMapToken(token), goal, policy, {
    remainingFeet: feet,
    allegiance: allegianceOf(token.side),
    occupants: occupantsFor(view.tokens, allegianceOf(token.side)),
  });
  if (!route) return { kind: 'blocked' };
  if (route.path.length === 0) return { kind: 'stay' };
  if (turn && token.conditions.includes('prone')) return { kind: 'prone' };
  if (route.cost <= feet) {
    const provokes =
      turn && rules
        ? provokedBy(token, route.path, turn.threats, view.tokens, view.map.cellFeet, rules)
        : [];
    return { kind: 'go', ...route, ...(provokes.length > 0 && { provokes }) };
  }
  return { kind: 'far', ...route, ...(turn ? { left: turn.leftFeet } : {}) };
}

/** Game master's free move, whatever lies between. */
export function planFreeMove(token: BoardToken, goal: Cell): MovePlan {
  if (goal.x === token.x && goal.y === token.y) return { kind: 'stay' };
  return { kind: 'go', path: [goal], cost: 0, free: true };
}

/** A neighbour reached only by detour is blocked: a key never walks farther than it says. */
export function planStep(
  view: ViewAnswer,
  token: BoardToken,
  step: { dx: number; dy: number },
  policy: MovementPolicy,
  turn: TurnMovement | null = null,
  rules: CombatPolicy | null = null,
): Exclude<MovePlan, { kind: 'stay' }> {
  const plan = planMove(
    view,
    token,
    { x: token.x + step.dx, y: token.y + step.dy },
    policy,
    turn,
    rules,
  );
  return plan.kind === 'stay' || ('path' in plan && plan.path.length > 1)
    ? { kind: 'blocked' }
    : plan;
}
