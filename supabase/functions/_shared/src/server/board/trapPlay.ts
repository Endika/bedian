// Generated from src/server/board/trapPlay.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { Trap, Zone } from '../../domain/board/GridMap.ts';
import type { Sha256 } from '../../domain/dice/commitment.ts';
import type { EffectRequest } from '../combat/effectPlan.ts';
import { uuidFromKey } from '../combat/uuidFromKey.ts';

const UNNAMED = 'Trampa';

/** Whether a trap does anything to the creature that goes off in it: without damage or a condition it only goes off, and the game master decides. */
export const hasEffect = ({ damage, conditionId }: Trap): boolean =>
  damage !== null || conditionId !== null;

/** The saving throw of `tokenId` against the trap of a zone, which nobody causes. */
export const trapEffect = (
  tokenId: string,
  zone: Pick<Zone, 'name'>,
  trap: Trap,
): EffectRequest => ({
  kind: 'save',
  tokenId,
  label: zone.name.trim() || UNNAMED,
  abilityId: trap.abilityId,
  dc: trap.dc,
  damage: trap.damage,
  damageTypeId: trap.damageTypeId,
  halfOnSuccess: trap.halfOnSuccess,
  conditionId: trap.conditionId,
});

/** What the record says when a trap goes off, for everybody. */
export const trapText = (who: BoardToken, zone: Pick<Zone, 'name'>): string => {
  const name = zone.name.trim();
  return name === ''
    ? `${who.label} activa una trampa.`
    : `${who.label} activa una trampa: ${name}.`;
};

/** The keys of the n-th time a zone goes off: the one its lines are written under and the one its effect is, the same however often the move is made again. */
export async function trapKeys(
  sha256: Sha256,
  boardId: string,
  zoneId: string,
  count: number,
): Promise<{ lineKey: string; effectKey: string }> {
  const name = `trap:${boardId}:${zoneId}:${count}`;
  return {
    lineKey: await uuidFromKey(sha256, `${name}:line`, 0),
    effectKey: await uuidFromKey(sha256, `${name}:effect`, 0),
  };
}
