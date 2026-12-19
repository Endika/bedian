import { allegianceOf, type BoardToken, toMapToken } from '../../../domain/board/BoardToken';
import type { Cell } from '../../../domain/board/edges';
import { findPath } from '../../../domain/board/findPath';
import type { Allegiance, MovementPolicy } from '../../../domain/mechanics/MovementPolicy';
import type { ViewAnswer } from '../BoardGateway';

/** What a creature has left of the movement of its turn in a combat. */
export type TurnMovement = { leftFeet: number };

/**
 * What dropping a token on a cell would do: nothing, because it is already there; nothing, because no
 * route leads there; nothing, because the creature of a combat has to stand up first; a route that costs
 * more than the token has left (`left` is what is left of the turn, in a combat); or a walk the server may allow.
 */
export type MovePlan =
  | { kind: 'stay' }
  | { kind: 'blocked' }
  | { kind: 'prone' }
  | { kind: 'far'; path: Cell[]; cost: number; left?: number }
  | { kind: 'go'; path: Cell[]; cost: number; free?: true };

/**
 * The cheapest route for a token of the view to the goal, worked out with the same map, tokens and
 * speed that the server judges a move with, so that what is drawn is what will be answered. In the turn of a
 * combat (`turn`) the budget is what is left of the movement of the turn, and a prone creature does not walk.
 */
export function planMove(
  view: ViewAnswer,
  token: BoardToken,
  goal: Cell,
  policy: MovementPolicy,
  turn: TurnMovement | null = null,
): MovePlan {
  const feet = turn?.leftFeet ?? token.speedFeet;
  const map = { ...view.map, tokens: view.tokens.map(toMapToken) };
  const route = findPath(map, toMapToken(token), goal, policy, {
    remainingFeet: feet,
    allegiance: allegianceOf(token.side),
    occupants: new Map<string, Allegiance>(
      view.tokens.map((other) => [other.id, allegianceOf(other.side)]),
    ),
  });
  if (!route) return { kind: 'blocked' };
  if (route.path.length === 0) return { kind: 'stay' };
  if (turn && token.conditions.includes('prone')) return { kind: 'prone' };
  if (route.cost <= feet) return { kind: 'go', ...route };
  return { kind: 'far', ...route, ...(turn ? { left: turn.leftFeet } : {}) };
}

/** What dropping a token on a cell would do when the game master moves it freely: it goes there, whatever lies between. */
export function planFreeMove(token: BoardToken, goal: Cell): MovePlan {
  if (goal.x === token.x && goal.y === token.y) return { kind: 'stay' };
  return { kind: 'go', path: [goal], cost: 0, free: true };
}

/**
 * What a step of one cell asks for. A route that goes around is no step: if the cell next door is
 * reached only by a detour or is not another cell, the step is blocked, so that a key never walks farther than it says.
 */
export function planStep(
  view: ViewAnswer,
  token: BoardToken,
  step: { dx: number; dy: number },
  policy: MovementPolicy,
  turn: TurnMovement | null = null,
): Exclude<MovePlan, { kind: 'stay' }> {
  const plan = planMove(view, token, { x: token.x + step.dx, y: token.y + step.dy }, policy, turn);
  return plan.kind === 'stay' || ('path' in plan && plan.path.length > 1)
    ? { kind: 'blocked' }
    : plan;
}
