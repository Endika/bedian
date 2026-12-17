import type { Seat } from '../../application/campaign/CampaignSeats';
import { turnBanner } from '../../application/table/turnBanner';
import type { TurnView } from './useTurn';
import './turn.css';

type Props = {
  turn: TurnView;
  isGm: boolean;
  seats: readonly Pick<Seat, 'id' | 'characters'>[];
};

/** Above the chat: whose turn it is at the table, and the button that fits when something is asked of the person. */
export function TurnBanner({ turn, isGm, seats }: Props) {
  const banner = turnBanner(turn.state, { isGm }, seats, turn.aiAvailable);
  return (
    <section class="turn-banner" aria-label="Turno de la mesa">
      <p class="turn-banner-text" role="status">
        {banner.text}
        {banner.detail === null ? null : <span class="form-note"> {banner.detail}</span>}
      </p>
      {banner.action === null ? null : (
        <button
          type="button"
          class="button"
          aria-disabled={turn.busy ? 'true' : undefined}
          onClick={() =>
            turn.busy ? undefined : banner.action === 'retry' ? turn.retry() : turn.endAnswer()
          }
        >
          {banner.action === 'retry' ? 'Reintentar' : 'He terminado de responder'}
        </button>
      )}
      {turn.error === null ? null : (
        <p class="form-error" role="alert">
          {turn.error}
        </p>
      )}
    </section>
  );
}
