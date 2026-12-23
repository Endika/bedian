import { creatureStockName } from '../../../domain/board/creaturePortrait';
import type { MapToken } from '../../../domain/board/GridMap';
import type { CombatContent, CombatRoll, Signature } from '../../gamelog/combatEvents';

type Placed = Pick<MapToken, 'id' | 'label' | 'x' | 'y'>;

export const BASE = {
  size: 1,
  category: 'medium',
  monsterId: null,
  ownerId: null,
  hidden: false,
} as const;

export const hero = (placed: Placed, portrait: string): MapToken => ({
  ...BASE,
  ...placed,
  kind: 'player',
  side: 'party',
  defaultPortrait: portrait,
});

export const creature = (
  placed: Placed,
  monsterId: string,
  rest: Pick<MapToken, 'kind' | 'side' | 'hidden'>,
): MapToken => ({
  ...BASE,
  ...placed,
  ...rest,
  monsterId,
  defaultPortrait: creatureStockName(monsterId),
});

export const naira: Signature = { tokenId: 'naira', name: 'Naira' };
export const brom: Signature = { tokenId: 'brom', name: 'Brom' };
export const archer: Signature = { tokenId: 'skeleton-archer', name: 'Esqueleto' };
export const swordsman: Signature = { tokenId: 'skeleton-swordsman', name: 'Esqueleto' };

type Blow = {
  rollId: string;
  by: Signature;
  target: Signature;
  range: 'melee' | 'ranged';
  natural: number;
  total: number;
  outcome: 'hit' | 'crit';
  damage: { spec: string; total: number; damageTypeId: string };
};

export const attack = ({ by, damage, rollId, ...blow }: Blow): CombatRoll => ({
  kind: 'combat_roll',
  what: 'attack',
  spec: '1d20',
  who: by,
  rollId,
  damageTypeId: damage.damageTypeId,
  damage: { ...damage, rollId: `${rollId}d` },
  ...blow,
});

export const down = (who: Signature, by: Signature): CombatContent => ({
  kind: 'combat_effect',
  what: 'down',
  who,
  by,
});

export const FOE = { kind: 'monster', side: 'foe', hidden: true } as const;
