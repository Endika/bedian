import type { BoardToken } from '../../domain/board/BoardToken';
import { type DistanceUnit, distanceText } from '../../domain/campaign/distanceUnit';

const CELL_FEET = 5;

/** The feet between the nearest cells of two creatures, a diagonal costing as much as a straight step. */
export function distanceFeet(a: BoardToken, b: BoardToken): number {
  const across = (from: number, size: number, to: number, toSize: number) =>
    Math.max(0, to - (from + size - 1), from - (to + toSize - 1));
  return CELL_FEET * Math.max(across(a.x, a.size, b.x, b.size), across(a.y, a.size, b.y, b.size));
}

export type TargetChoice = { id: string; name: string; label: string; feet: number };

const isDown = (token: BoardToken): boolean =>
  token.hpState === 'down' || (token.hpCurrent !== null && token.hpCurrent <= 0);

/**
 * The creatures in view that `actor` may attack: those of the other side that are still on their feet,
 * the nearest first. The board is the viewer's, so a creature they do not see is not here.
 */
export function targetChoices(
  actor: BoardToken,
  tokens: readonly BoardToken[],
  unit: DistanceUnit,
): TargetChoice[] {
  const hostile = actor.side === 'party' ? 'foe' : 'party';
  return tokens
    .filter((token) => token.side === hostile && !isDown(token))
    .map((token) => {
      const feet = distanceFeet(actor, token);
      return {
        id: token.id,
        name: token.label,
        label: `${token.label}, a ${distanceText(feet, unit)}`,
        feet,
      };
    })
    .sort((a, b) => a.feet - b.feet || a.name.localeCompare(b.name, 'es'));
}
