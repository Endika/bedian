import type { TurnMovement } from '../board/table/planMove';
import type { CombatView } from './CombatGateway';
import { currentEntry } from './combatTexts';
import { resourcesOf } from './resourcesOf';

/** The creatures of the slot in turn, as far as the viewer is told them. */
export const inTurnIds = (combat: CombatView | null): readonly string[] =>
  (combat && currentEntry(combat)?.tokenIds) || [];

/** What the creature has left of the movement of its turn, when it is in turn and the viewer is told so. */
export function turnMovement(combat: CombatView | null, tokenId: string): TurnMovement | null {
  const entry = combat && currentEntry(combat);
  const left = entry?.tokenIds.includes(tokenId) ? resourcesOf(entry, tokenId) : null;
  return left && { leftFeet: left.movementLeftFeet, threats: left.threats };
}
