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
  combat: CombatState;
  /** The last session is over and nobody has gone on playing. */
  closed?: boolean;
  /** The chat in sight says the same: only what asks for something takes room. */
  quiet?: boolean;
  children?: ComponentChildren;
};

const LABELS = {
  retry: 'Reintentar',
  'end-answer': 'He terminado de responder',
  'end-turn': END_TURN,
} as const satisfies Record<NonNullable<Banner['action']>, string>;

export function TurnBanner({
  turn,
  isGm,
  seats,
  combat,
  closed = false,
  quiet = false,
  children,
}: Props) {
  const banner = turnBanner(turn.state, { isGm }, seats, turn.aiAvailable, combat.view, closed);
  const busy = banner.action === 'end-turn' ? combat.busy : turn.busy;
  const run = () => {
    if (busy) return undefined;
    if (banner.action === 'retry') return turn.retry();
    return banner.action === 'end-turn' ? combat.endTurn() : turn.endAnswer();
  };
  const idle =
    quiet &&
    combat.view === null &&
    banner.action === null &&
    !turn.asking &&
    turn.error === null &&
    combat.error === null;
  return (
    <section class={idle ? 'visually-hidden' : 'turn-banner'} aria-label="Turno de la mesa">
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
