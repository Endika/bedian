import { useId } from 'preact/hooks';
import { HOLD_REACTION, holdReactionNote } from '../../application/combat/combatTexts';
import type { ReactionSwitch as Switch } from '../../application/combat/reactionSwitch';

type Props = {
  choice: Switch;
  /** Named when the person decides for several creatures. */
  named: boolean;
  busy: boolean;
  onChange(hold: boolean): void;
};

/** A held reaction makes no opportunity attack; it may be changed out of turn. */
export function ReactionSwitch({ choice, named, busy, onChange }: Props) {
  const id = useId();
  return (
    <label class="turn-bar-hold" for={id}>
      <input
        id={id}
        type="checkbox"
        checked={choice.held}
        aria-disabled={busy ? 'true' : undefined}
        onChange={(event) => {
          if (busy) {
            event.currentTarget.checked = choice.held;
            return;
          }
          onChange(event.currentTarget.checked);
        }}
      />{' '}
      {named ? `${HOLD_REACTION}: ${choice.name}` : HOLD_REACTION}
      {choice.held ? <span class="form-note"> {holdReactionNote}</span> : null}
    </label>
  );
}
