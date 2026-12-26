import { useMemo } from 'preact/hooks';
import { fightOn } from '../../../application/effects/combatDice';
import type { useGameLog } from '../../chat/useGameLog';
import { useTableRolls } from '../../dice/useTableRolls';
import { useSceneHold } from '../useSceneHold';

type Inputs = {
  campaignId: string;
  userId: string;
  isGm: boolean;
  asGm: boolean;
  animates: boolean;
  record: ReturnType<typeof useGameLog>;
};

export function useSeatDice({ campaignId, userId, isGm, asGm, animates, record }: Inputs) {
  const hold = useSceneHold({ fresh: record.fresh, asGm, active: animates });
  const rolls = useTableRolls({
    campaignId,
    userId,
    isGm,
    animates,
    events: record.events,
    fresh: record.fresh,
    asGm,
    fighting: fightOn(record.events),
    waiting: hold.waiting,
    onSettled: record.refresh,
  });
  // The chat tells a fight when its blow lands, not before.
  const told = useMemo(
    () =>
      hold.withheld.size === 0
        ? record
        : { ...record, events: record.events.filter(({ seq }) => !hold.withheld.has(seq)) },
    [record, hold.withheld],
  );
  return { hold, rolls, told };
}
