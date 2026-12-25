import type { ComponentChildren } from 'preact';
import type { Seat } from '../../application/campaign/CampaignSeats';
import { END_TURN } from '../../application/combat/combatTexts';
import { type Banner, turnBanner } from '../../application/table/turnBanner';
import type { CombatState } from '../combat/useCombat';
import { NobodyStanding } from './NobodyStanding';
import type { TurnView } from './useTurn';
import './turn.css';

type Props = {
  turn: TurnView;
  isGm: boolean;
  seats: readonly Pick<Seat, 'id' | 'characters'>[];
  /** The combat of the table: while there is one the banner says whose turn it is in it. */
  combat: CombatState;
  /** The last session is over and nobody has gone on playing. */
  closed?: boolean;
  /** What goes under the text and the button: the bar of the turn of the person's own creature. */
  children?: ComponentChildren;
};

const LABELS = {
  retry: 'Reintentar',
  'end-answer': 'He terminado de responder',
  'end-turn': END_TURN,
} as const satisfies Record<NonNullable<Banner['action']>, string>;

/** Above the chat: whose turn it is at the table, and the button that fits when something is asked of the person. */
export function TurnBanner({ turn, isGm, seats, combat, closed = false, children }: Props) {
  const banner = turnBanner(turn.state, { isGm }, seats, turn.aiAvailable, combat.view, closed);
  const busy = banner.action === 'end-turn' ? combat.busy : turn.busy;
  const run = () => {
    if (busy) return undefined;
    if (banner.action === 'retry') return turn.retry();
    return banner.action === 'end-turn' ? combat.endTurn() : turn.endAnswer();
  };
  return (
    <section class="turn-banner" aria-label="Turno de la mesa">
      {turn.asking ? (
        <NobodyStanding isGm={isGm} onGoOn={turn.goOn} onEnd={combat.end} />
      ) : (
        <p class="turn-banner-text" role="status">
          {banner.text}
          {banner.detail === null ? null : <span class="form-note"> {banner.detail}</span>}
        </p>
      )}
      {turn.asking || banner.action === null ? null : (
        <button
          type="button"
          class="button button-quiet"
          aria-disabled={busy ? 'true' : undefined}
          onClick={run}
        >
          {LABELS[banner.action]}
        </button>
      )}
      {children}
      {turn.error === null ? null : (
        <p class="form-error" role="alert">
          {turn.error}
        </p>
      )}
      {combat.error === null ? null : (
        <p class="form-error" role="alert">
          {combat.error}
        </p>
      )}
    </section>
  );
}
