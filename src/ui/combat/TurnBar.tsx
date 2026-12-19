import { useId, useState } from 'preact/hooks';
import { ACTING_WITH, TURN_BAR_LABEL } from '../../application/combat/combatTexts';
import { turnBar } from '../../application/combat/turnBar';
import type { BoardToken } from '../../domain/board/BoardToken';
import type { DistanceUnit } from '../../domain/campaign/distanceUnit';
import type { CombatState } from './useCombat';

type Props = {
  combat: CombatState;
  /** The tokens of the board the person looks at. */
  tokens: readonly BoardToken[];
  selectedId: string | null;
  isGm: boolean;
  unit: DistanceUnit;
};

/** Over the chat, when the creature of the person has the turn: what it has left, and what it may do about it. */
export function TurnBar({ combat, tokens, selectedId, isGm, unit }: Props) {
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const id = useId();
  const bar = turnBar(combat.view, { tokens, chosenId, selectedId, isGm, unit });
  if (bar === null) return null;
  const { actor } = bar;
  return (
    <fieldset class="turn-bar">
      <legend class="visually-hidden">{TURN_BAR_LABEL}</legend>
      {bar.slot.length > 1 ? (
        <label class="turn-bar-actor">
          {ACTING_WITH}{' '}
          <select
            class="control"
            value={actor.id}
            onChange={(event) => setChosenId(event.currentTarget.value)}
          >
            {bar.slot.map(({ id: tokenId, name }) => (
              <option key={tokenId} value={tokenId}>
                {name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <p class="turn-bar-movement">{bar.movement}</p>
      <ul class="turn-bar-economy">
        {bar.economy.map(({ id: slot, text, spent }) => (
          <li key={slot} class="turn-bar-chip" data-spent={spent}>
            {text}
          </li>
        ))}
      </ul>
      <div class="turn-bar-actions">
        {bar.actions.map(({ id: what, label, act, why }) => {
          const blocked = why !== null || combat.busy;
          const reason = `${id}-${what}`;
          return (
            <button
              key={what}
              type="button"
              class="button"
              aria-disabled={blocked ? 'true' : undefined}
              aria-describedby={why === null ? undefined : reason}
              title={why ?? undefined}
              onClick={async () => {
                if (blocked) return;
                const done = await combat.act(actor.id, act);
                setSaid(done === null ? '' : `${label}: hecho con ${actor.name}.`);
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
      </div>
      <p class="visually-hidden" role="status">
        {said}
      </p>
    </fieldset>
  );
}
