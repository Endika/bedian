import type { TurnMovement } from '../board/table/planMove';
import type { CombatView } from './CombatGateway';
import { currentEntry } from './combatTexts';
import { resourcesOf } from './resourcesOf';

export const inTurnIds = (combat: CombatView | null): readonly string[] =>
  (combat && currentEntry(combat)?.tokenIds) || [];

/** Null unless in turn and told. */
export function turnMovement(combat: CombatView | null, tokenId: string): TurnMovement | null {
  const entry = combat && currentEntry(combat);
  const left = entry?.tokenIds.includes(tokenId) ? resourcesOf(entry, tokenId) : null;
  return left && { leftFeet: left.movementLeftFeet, threats: left.threats };
}
