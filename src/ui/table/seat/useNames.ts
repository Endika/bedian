import { useCallback, useMemo } from 'preact/hooks';
import { principalOf } from '../../../application/campaign/seats';
import type { RollMessage } from '../../../application/dice/RollMessage';
import { actorName } from '../../../application/gamelog/actorName';
import type { GameActor } from '../../../application/gamelog/GameEvent';
import { createSpeakers } from '../../../application/table/speakers';
import type { BoardToken } from '../../../domain/board/BoardToken';
import { useProfile } from '../../auth/ProfileProvider';
import type { useSeatList } from '../../board/useSeats';

const YOU = 'Tú';
const SOMEONE = 'Alguien de la mesa';

/** What those at the table are called, as whoever looks reads it. */
export function useNames(
  userId: string,
  seats: ReturnType<typeof useSeatList>['seats'],
  tokens: readonly BoardToken[],
) {
  const { displayName } = useProfile();
  const nameOf = useCallback(
    (id: string) => seats.find((seat) => seat.userId === id)?.displayName,
    [seats],
  );
  const speakers = useMemo(
    () => createSpeakers({ seats, tokens, viewerId: userId }),
    [seats, tokens, userId],
  );
  const whoOfActor = useCallback(
    (actor: GameActor) =>
      actorName(actor, {
        userId,
        ownName: displayName,
        nameOf,
        companionName: (id) => {
          const seat = seats.find((candidate) => candidate.id === id);
          return seat && principalOf(seat)?.name;
        },
      }),
    [userId, displayName, seats, nameOf],
  );
  const whoOfRoll = ({ actorId }: RollMessage) =>
    actorId === userId ? (displayName ?? YOU) : (nameOf(actorId) ?? SOMEONE);
  return { speakers, whoOfActor, whoOfRoll };
}
