// Generated from src/server/board/trapPlay.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { GridMap, Trap, Zone } from '../../domain/board/GridMap.ts';
import { burstStart } from '../../domain/board/traps.ts';
import type { Sha256 } from '../../domain/dice/commitment.ts';
import type { EffectRequest } from '../combat/effectPlan.ts';
import { uuidFromKey } from '../combat/uuidFromKey.ts';

const UNNAMED = 'Trampa';

/** Without damage or a condition the game master decides. */
export const hasEffect = ({ damage, conditionId }: Trap): boolean =>
  damage !== null || conditionId !== null;

/** Nobody causes it. */
export const trapEffect = (
  map: Pick<GridMap, 'width'>,
  tokenId: string,
  zone: Pick<Zone, 'name' | 'cells'>,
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
  ...(trap.burstFeet !== undefined && {
    burst: { ...burstStart(map, zone), feet: trap.burstFeet },
  }),
});

export const trapText = (who: BoardToken, zone: Pick<Zone, 'name'>): string => {
  const name = zone.name.trim();
  return name === ''
    ? `${who.label} activa una trampa.`
    : `${who.label} activa una trampa: ${name}.`;
};

/** For the n-th time a zone goes off; the same however often the move is retried. */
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
