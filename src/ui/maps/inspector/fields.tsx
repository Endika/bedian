import { useEffect, useRef, useState } from 'preact/hooks';
import {
  type DistanceUnit,
  distanceFieldValue,
  distanceRangeMessage,
  parseDistance,
} from '../../../domain/campaign/distanceUnit';
import type { Refusal } from './useEdits';

let fieldCount = 0;
/** A stable id for the message of a field, so that the input can point at it. */
const useMessageId = (): string => useRef(`field-message-${++fieldCount}`).current;

type FieldProps<T> = { label: string; value: T; onCommit(value: T): Refusal };

/** A text field that commits when the person is done with it (change), not on every key, and says why it refuses what it refuses. */
export function TextField({
  label,
  value,
  max,
  onCommit,
  focusTarget,
  optional = false,
}: FieldProps<string> & { max: number; focusTarget?: string; optional?: boolean }) {
  const [text, setText] = useState(value);
  const [error, setError] = useState<string | null>(null);
  const messageId = useMessageId();
  useEffect(() => setText(value), [value]);
  return (
    <div class="field-inline">
      <label for={`${messageId}-input`}>{label}</label>
      <input
        id={`${messageId}-input`}
        type="text"
        data-focus-target={focusTarget}
        value={text}
        maxLength={max}
        autocomplete="off"
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? messageId : undefined}
        onInput={(event) => setText(event.currentTarget.value)}
        onChange={(event) => {
          const next = event.currentTarget.value;
          if (next.trim() === '' && !optional) {
            setError('No puede quedarse vacío.');
            return;
          }
          setError(null);
          if (onCommit(next)) setText(value);
        }}
      />
      {error ? (
        <span id={messageId} role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}

/** How a number field writes its value, reads what is typed and says what it refuses. */
type Codec = {
  show(value: number): string;
  /** The value the text means, or null when it is not one. */
  parse(raw: string): number | null;
  /** A bound of the range as the input attributes want it. */
  bound(value: number): number;
  rangeMessage(min: number, max: number): string;
};

const INTEGERS: Codec = {
  show: String,
  parse: (raw) => (raw !== '' && Number.isInteger(Number(raw)) ? Number(raw) : null),
  bound: (value) => value,
  rangeMessage: (min, max) => `Un número entero de ${min} a ${max}.`,
};

/** A field of distances: the value is in feet, what is shown and typed is in the unit. */
export const distances = (unit: DistanceUnit): Codec => ({
  show: (value) => distanceFieldValue(value, unit),
  parse: (raw) => parseDistance(raw, unit),
  bound: (value) => Number(distanceFieldValue(value, unit)),
  rangeMessage: (min, max) => distanceRangeMessage(min, max, unit),
});

/** A number field with a range; empty means «none» when `optional`. Whole numbers unless it has a `codec`. */
export function NumberField({
  label,
  value,
  min,
  max,
  step,
  optional,
  codec = INTEGERS,
  onCommit,
}: FieldProps<number | null> & {
  min: number;
  max: number;
  step?: number;
  optional?: boolean;
  codec?: Codec;
}) {
  const show = (shown: number | null): string => (shown === null ? '' : codec.show(shown));
  const [text, setText] = useState(show(value));
  const [error, setError] = useState<string | null>(null);
  const messageId = useMessageId();
  useEffect(() => setText(show(value)), [value]);
  return (
    <div class="field-inline">
      <label for={`${messageId}-input`}>{label}</label>
      <input
        id={`${messageId}-input`}
        type="number"
        inputMode="numeric"
        min={codec.bound(min)}
        max={codec.bound(max)}
        step={step}
        value={text}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? messageId : undefined}
        onInput={(event) => setText(event.currentTarget.value)}
        onChange={(event) => {
          const raw = event.currentTarget.value.trim();
          if (optional && raw === '') {
            setError(null);
            onCommit(null);
            return;
          }
          const number = codec.parse(raw);
          if (number === null || number < min || number > max) {
            setError(codec.rangeMessage(min, max));
            return;
          }
          setError(null);
          if (onCommit(number)) setText(show(value));
        }}
      />
      {error ? (
        <span id={messageId} role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}

export function SelectField<T extends string>({
  label,
  value,
  options,
  onCommit,
}: FieldProps<T> & { options: readonly { value: T; label: string }[] }) {
  const messageId = useMessageId();
  return (
    <div class="field-inline">
      <label for={`${messageId}-input`}>{label}</label>
      <select
        class="control"
        id={`${messageId}-input`}
        value={value}
        onChange={(event) => {
          // The select shows the map's value, not the one picked: the new render brings it in when
          // the map takes it.
          onCommit(event.currentTarget.value as T);
          event.currentTarget.value = value;
        }}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** A choice among a few options as a row of buttons, one pressed: quicker to read and to hit than a list. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onCommit,
}: FieldProps<T> & { options: readonly { value: T; label: string; detail?: string }[] }) {
  return (
    <fieldset class="segmented">
      <legend>{label}</legend>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => option.value !== value && onCommit(option.value)}
        >
          {option.label}
          {option.detail ? <span class="segmented-detail"> {option.detail}</span> : null}
        </button>
      ))}
    </fieldset>
  );
}

export function CheckField({
  label,
  checked,
  onCommit,
}: {
  label: string;
  checked: boolean;
  onCommit(checked: boolean): Refusal;
}) {
  return (
    <label class="check-inline">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onCommit(event.currentTarget.checked)}
      />
      {label}
    </label>
  );
}

export function Notice({ text }: { text: Refusal }) {
  return text ? (
    <p class="map-notice" role="alert">
      {text}
    </p>
  ) : null;
}

export const placeText = (x: number, y: number): string => `columna ${x + 1}, fila ${y + 1}`;
