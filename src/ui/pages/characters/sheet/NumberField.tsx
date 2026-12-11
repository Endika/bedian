import { useEffect, useState } from 'preact/hooks';
import { parseCount } from '../../../../application/character/sheet/edits';

/**
 * A whole number the person types. What is not a number, or is below the minimum, is never taken
 * and the field goes back to the value it holds when left; what is above the maximum is taken as
 * the maximum, and the field says so at once.
 */
export function NumberField({
  id,
  label,
  value,
  min,
  max,
  onCommit,
}: {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly onCommit: (value: number) => void;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <div class="sheet-number">
      <label for={id}>{label}</label>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autocomplete="off"
        value={text}
        onInput={(event) => {
          const typed = event.currentTarget.value;
          setText(typed);
          const number = parseCount(typed);
          if (number === null || number < min) return;
          const taken = Math.min(number, max);
          setText(String(taken));
          onCommit(taken);
        }}
        onBlur={() => setText(String(value))}
      />
    </div>
  );
}
