import { useEffect, useRef } from 'preact/hooks';
import type { AttackChoice } from '../../application/combat/attackChoices';
import type { TargetChoice } from '../../application/combat/attackTargets';
import {
  AIM_HINT,
  BACK,
  CANCEL,
  NO_TARGETS,
  PICK_ATTACK,
  pickTarget,
} from '../../application/combat/combatTexts';
import './attackPicker.css';

type Props = {
  /** The attack already chosen, when the person is choosing the target. */
  attack: AttackChoice | null;
  attacks: readonly AttackChoice[];
  targets: readonly TargetChoice[];
  onAttack(attack: AttackChoice): void;
  onTarget(attack: AttackChoice, target: TargetChoice): void;
  /** Goes back to the attacks, or leaves when there is nothing to go back to. */
  onBack(): void;
  onLeave(): void;
  /** Whether going back leads to the list of attacks. */
  canGoBack: boolean;
};

/** Under the bar of the turn: the attacks of the sheet, and then the creatures that may be attacked, with how far each is. */
export function AttackPicker({
  attack,
  attacks,
  targets,
  onAttack,
  onTarget,
  onBack,
  onLeave,
  canGoBack,
}: Props) {
  const box = useRef<HTMLFieldSetElement>(null);
  const step = attack === null ? 'attack' : 'target';

  useEffect(() => {
    box.current?.querySelector('button')?.focus();
  }, [step]);

  return (
    <fieldset class="turn-bar-picker" ref={box}>
      <legend>{attack === null ? PICK_ATTACK : pickTarget(attack.name)}</legend>
      {attack === null ? (
        <ul class="turn-bar-choices">
          {attacks.map((choice) => (
            <li key={choice.id}>
              <button type="button" class="button" onClick={() => onAttack(choice)}>
                {choice.label}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <>
          <p class="form-note">{AIM_HINT}</p>
          {targets.length === 0 ? <p>{NO_TARGETS}</p> : null}
          <ul class="turn-bar-choices">
            {targets.map((target) => (
              <li key={target.id}>
                <button type="button" class="button" onClick={() => onTarget(attack, target)}>
                  {target.label}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <div class="turn-bar-picker-end">
        {canGoBack && attack !== null ? (
          <button type="button" class="button button-quiet" onClick={onBack}>
            {BACK}
          </button>
        ) : null}
        <button type="button" class="button button-quiet" onClick={onLeave}>
          {CANCEL}
        </button>
      </div>
    </fieldset>
  );
}
