import { useEffect, useRef } from 'preact/hooks';
import type { TargetChoice } from '../../application/combat/attackTargets';
import {
  AIM_HINT,
  AMOUNT_HINT,
  AMOUNT_LABEL,
  CANCEL,
  pickTarget,
} from '../../application/combat/combatTexts';
import './attackPicker.css';

type Props = {
  name: string;
  targets: readonly TargetChoice[];
  /** The hit points it may give, or null for a feature that gives none. */
  pool: number | null;
  /** What is said when there is nobody. */
  nobody: string;
  amount: string;
  onAmount(amount: string): void;
  onTarget(target: TargetChoice): void;
  onLeave(): void;
};

/** Under the bar of the turn: whom a feature is for, and how many hit points it gives if it gives any. */
export function TouchPicker({
  name,
  targets,
  pool,
  nobody,
  amount,
  onAmount,
  onTarget,
  onLeave,
}: Props) {
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    list.current?.querySelector('button')?.focus();
  }, [name]);

  return (
    <fieldset class="turn-bar-picker">
      <legend>{pickTarget(name)}</legend>
      {targets.length === 0 ? <p>{nobody}</p> : <p class="form-note">{AIM_HINT}</p>}
      {pool === null || targets.length === 0 ? null : (
        <label class="turn-bar-amount">
          {AMOUNT_LABEL}{' '}
          <input
            class="control"
            type="number"
            inputMode="numeric"
            min={1}
            max={pool}
            placeholder={AMOUNT_HINT}
            value={amount}
            onInput={(event) => onAmount(event.currentTarget.value)}
          />
        </label>
      )}
      <ul class="turn-bar-choices" ref={list}>
        {targets.map((target) => (
          <li key={target.id}>
            <button type="button" class="button" onClick={() => onTarget(target)}>
              {target.label}
            </button>
          </li>
        ))}
      </ul>
      <div class="turn-bar-picker-end">
        <button type="button" class="button button-quiet" onClick={onLeave}>
          {CANCEL}
        </button>
      </div>
    </fieldset>
  );
}
