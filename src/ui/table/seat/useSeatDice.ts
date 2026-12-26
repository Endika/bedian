import { useMemo } from 'preact/hooks';
import { fightOn } from '../../../application/effects/combatDice';
import type { useGameLog } from '../../chat/useGameLog';
import { useTableRolls } from '../../dice/useTableRolls';
import { useSceneHold } from '../useSceneHold';

type Inputs = {
  campaignId: string;
  userId: string;
  isGm: boolean;
  /** Whether the person looks at the table as the game master does. */
  asGm: boolean;
  /** Whether the board is there to throw the dice on it. */
  animates: boolean;
  record: ReturnType<typeof useGameLog>;
};

/** The dice of the table and the scenes of its fights, with the record as far as they have been shown. */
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
