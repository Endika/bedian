import type { RefObject } from 'preact';
import { useId } from 'preact/hooks';
import { ATTACK_LABEL } from '../../application/combat/combatTexts';
import type { BarAction, TurnBar } from '../../application/combat/turnBar';

type Props = {
  bar: TurnBar;
  canAttack: boolean;
  /** Why the creature cannot attack now, or null. */
  blockedAttack: string | null;
  attackButton: RefObject<HTMLButtonElement | null>;
  /** Whether an attack or a touch is being chosen. */
  choosing: boolean;
  busy: boolean;
  /** Whether all the actions are shown on a small screen. */
  more: boolean;
  onMore(): void;
  onAttack(): void;
  onAction(action: BarAction): unknown;
};

/** The buttons of the turn. One that cannot be used says why, and stays within reach of the keyboard. */
export function TurnBarActions({
  bar,
  canAttack,
  blockedAttack,
  attackButton,
  choosing,
  busy,
  more,
  onMore,
  onAttack,
  onAction,
}: Props) {
  const id = useId();
  return (
    <div class="turn-bar-actions" data-more={more}>
      {!canAttack ? null : (
        <button
          type="button"
          class="button"
          ref={attackButton}
          aria-haspopup="true"
          aria-expanded={choosing}
          aria-disabled={blockedAttack !== null || busy ? 'true' : undefined}
          aria-describedby={blockedAttack === null ? undefined : `${id}-attack`}
          title={blockedAttack ?? undefined}
          onClick={() => {
            if (blockedAttack !== null || busy) return;
            onAttack();
          }}
        >
          {ATTACK_LABEL}
          {blockedAttack === null ? null : (
            <span class="visually-hidden" id={`${id}-attack`}>
              {` (${blockedAttack})`}
            </span>
          )}
        </button>
      )}
      {bar.actions.map((action) => {
        const { id: what, label, why } = action;
        const blocked = why !== null || busy;
        const reason = `${id}-${what}`;
        return (
          <button
            key={what}
            type="button"
            class="button button-quiet"
            aria-disabled={blocked ? 'true' : undefined}
            aria-describedby={why === null ? undefined : reason}
            title={why ?? undefined}
            onClick={() => {
              if (blocked) return;
              return onAction(action);
            }}
          >
            {label}
            {why === null ? null : (
              <span class="visually-hidden" id={reason}>
                {` (${why})`}
              </span>
            )}
          </button>
        );
      })}
      {bar.actions.length > 1 ? (
        <button
          type="button"
          class="button button-quiet turn-bar-more"
          aria-expanded={more}
          onClick={onMore}
        >
          {more ? 'Menos' : 'Más…'}
        </button>
      ) : null}
    </div>
  );
}
