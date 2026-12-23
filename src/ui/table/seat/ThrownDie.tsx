import type { RollMessage } from '../../../application/dice/RollMessage';
import { rollerPiece } from '../../../application/dice/rollerToken';
import type { BoardToken } from '../../../domain/board/BoardToken';
import { useProfile } from '../../auth/ProfileProvider';
import type { Portraits } from '../../board/usePortraits';
import type { useSeatList } from '../../board/useSeats';
import { DieStage } from '../../dice/DieStage';
import type { useTableRolls } from '../../dice/useTableRolls';

type Props = {
  rolls: ReturnType<typeof useTableRolls>;
  userId: string;
  seats: ReturnType<typeof useSeatList>['seats'];
  tokens: readonly BoardToken[];
  portraits: Portraits | undefined;
};

/** The die in the air over the board, in the colour and with the piece of who throws it. */
export function ThrownDie({ rolls, userId, seats, tokens, portraits }: Props) {
  const { dieColor } = useProfile();
  const { thrown, phase } = rolls;
  const colorOf = (roll: RollMessage | undefined) => {
    if (!roll || roll.source === 'ai') return null;
    return roll.actorId === userId ? dieColor : (rolls.colors[roll.actorId] ?? null);
  };
  return (
    <DieStage
      overlay
      roll={thrown?.shown ?? null}
      waiting={phase === 'waiting'}
      waitingSides={rolls.shakeSides}
      waitingColor={dieColor}
      color={colorOf(thrown?.logged)}
      piece={rollerPiece(
        { actorId: thrown?.shown.actorId ?? userId, actorTokenId: thrown?.shown.actorTokenId },
        tokens,
        seats,
      )}
      portraits={portraits}
      onSettled={rolls.landed}
      bringIntoView={phase !== 'idle'}
    />
  );
}
