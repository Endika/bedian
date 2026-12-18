import { allegianceOf, type BoardToken, toMapToken } from '../../../domain/board/BoardToken';
import type { Cell } from '../../../domain/board/edges';
import { findPath } from '../../../domain/board/findPath';
import type { Allegiance, MovementPolicy } from '../../../domain/mechanics/MovementPolicy';
import type { ViewAnswer } from '../BoardGateway';

/**
 * What dropping a token on a cell would do: nothing, because it is already there; nothing, because no
 * route leads there; a route that costs more than the token has left; or a walk the server may allow.
 */
export type MovePlan =
  | { kind: 'stay' }
  | { kind: 'blocked' }
  | { kind: 'far'; path: Cell[]; cost: number }
  | { kind: 'go'; path: Cell[]; cost: number; free?: true };

/**
 * The cheapest route for a token of the view to the goal, worked out with the same map, tokens and
 * speed that the server judges a move with, so that what is drawn is what will be answered.
 */
export function planMove(
  view: ViewAnswer,
  token: BoardToken,
  goal: Cell,
  policy: MovementPolicy,
): MovePlan {
  const map = { ...view.map, tokens: view.tokens.map(toMapToken) };
  const route = findPath(map, toMapToken(token), goal, policy, {
    remainingFeet: token.speedFeet,
    allegiance: allegianceOf(token.side),
    occupants: new Map<string, Allegiance>(
      view.tokens.map((other) => [other.id, allegianceOf(other.side)]),
    ),
  });
  if (!route) return { kind: 'blocked' };
  if (route.path.length === 0) return { kind: 'stay' };
  return { kind: route.cost <= token.speedFeet ? 'go' : 'far', ...route };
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
): Exclude<MovePlan, { kind: 'stay' }> {
  const plan = planMove(view, token, { x: token.x + step.dx, y: token.y + step.dy }, policy);
  return plan.kind === 'stay' || ('path' in plan && plan.path.length > 1)
    ? { kind: 'blocked' }
    : plan;
}
