import type { BoardToken } from '../../domain/board/BoardToken';
import type { Cell } from '../../domain/board/edges';
import type { CombatPolicy, TurnAllowance } from '../../domain/mechanics/CombatPolicy';
import type { Threat } from './CombatGateway';

/** The server has chosen the creatures that can react: what the rules ask of one that may is already so. */
const READY: TurnAllowance = {
  movementFeet: 0,
  dashFeet: 0,
  standUpFeet: 0,
  attacksPerAction: 1,
  canAct: true,
  canReact: true,
};

/** The feet between the nearest cells of two creatures, a diagonal step costing what a straight one does. */
function feetBetween(
  a: Pick<BoardToken, 'x' | 'y' | 'size'>,
  b: Pick<BoardToken, 'x' | 'y' | 'size'>,
) {
  const across = (from: number, size: number, to: number, toSize: number) =>
    Math.max(0, to - (from + size - 1), from - (to + toSize - 1));
  return Math.max(across(a.x, a.size, b.x, b.size), across(a.y, a.size, b.y, b.size));
}

/**
 * The names of the creatures that the walk of `walker` along `path` would provoke, in the order of the path, asked of
 * the rules of the profile with the footprints of both and the walker on the cell it leaves at each step. Only the
 * creatures the viewer sees are asked: they are the `threats` the server told, and one that is not among `tokens` is
 * not named.
 */
export function provokedBy(
  walker: BoardToken,
  path: readonly Cell[],
  threats: readonly Threat[],
  tokens: readonly BoardToken[],
  cellFeet: number,
  rules: CombatPolicy,
): string[] {
  const stops: Cell[] = [{ x: walker.x, y: walker.y }, ...path];
  const names: string[] = [];
  for (let step = 0; step < path.length; step += 1) {
    const before = { ...walker, ...(stops[step] as Cell) };
    const after = { ...walker, ...(stops[step + 1] as Cell) };
    for (const { tokenId, reachFeet } of threats) {
      const reactor = tokens.find(({ id }) => id === tokenId);
      if (
        reactor &&
        !names.includes(reactor.label) &&
        rules.provokes(
          {
            feetBefore: feetBetween(reactor, before) * cellFeet,
            feetAfter: feetBetween(reactor, after) * cellFeet,
            disengaged: false,
            walking: true,
          },
          { reachFeet, allowance: READY, reactionUsed: false, holding: false, seesMover: true },
        )
      ) {
        names.push(reactor.label);
      }
    }
  }
  return names;
}
