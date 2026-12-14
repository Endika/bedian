import type { ComponentChildren } from 'preact';
import './wizard.css';

export interface ChoiceOption {
  readonly id: string;
  readonly label: string;
  readonly detail?: ComponentChildren;
  /** A short remark next to the label, such as a warning that the pick repeats one. */
  readonly note?: string | undefined;
  /** More about the option, outside its label so that it can hold links and folding text. */
  readonly extra?: ComponentChildren;
  readonly disabled?: boolean;
}

function OptionBody({ name, option }: { readonly name: string; readonly option: ChoiceOption }) {
  return (
    <span class="wz-option-body">
      <span class="wz-option-label">{option.label}</span>
      {option.note ? <span class="wz-option-note">{option.note}</span> : null}
      {option.detail ? (
        <span id={`${name}-${option.id}-detail`} class="wz-option-detail">
          {option.detail}
        </span>
      ) : null}
    </span>
  );
}

interface GroupProps {
  readonly legend: string;
  readonly hint?: ComponentChildren;
  readonly name: string;
  readonly options: readonly ChoiceOption[];
  readonly compact?: boolean;
}

/** A single choice among options, as radio buttons in a fieldset. */
export function ChoiceGroup({
  legend,
  hint,
  name,
  options,
  value,
  onChange,
  compact,
}: GroupProps & { readonly value: string | null; readonly onChange: (id: string) => void }) {
  return (
    <fieldset class="wz-group" aria-describedby={hint ? `${name}-hint` : undefined}>
      <legend>{legend}</legend>
      {hint ? (
        <p id={`${name}-hint`} class="wz-hint">
          {hint}
        </p>
      ) : null}
      <div class={compact ? 'wz-options wz-options-compact' : 'wz-options'}>
        {options.map((option) => (
          <div key={option.id} class="wz-choice">
            <label class="wz-option">
              <input
                type="radio"
                name={name}
                value={option.id}
                checked={value === option.id}
                disabled={option.disabled}
                aria-describedby={option.detail ? `${name}-${option.id}-detail` : undefined}
                onChange={() => onChange(option.id)}
              />
              <OptionBody name={name} option={option} />
            </label>
            {option.extra}
          </div>
        ))}
      </div>
    </fieldset>
  );
}

/** Several choices up to a maximum, as checkboxes; once the maximum is reached the rest are blocked until one is taken back. */
export function MultiChoice({
  legend,
  hint,
  name,
  options,
  selected,
  max,
  counter,
  onToggle,
  compact,
}: GroupProps & {
  readonly hint: ComponentChildren;
  readonly selected: readonly string[];
  readonly max: number;
  /** What is counted, as the text before the numbers: "Habilidades elegidas". */
  readonly counter: string;
  readonly onToggle: (id: string) => void;
}) {
  const full = selected.length >= max;
  return (
    <fieldset class="wz-group" aria-describedby={`${name}-hint`}>
      <legend>{legend}</legend>
      <p id={`${name}-hint`} class="wz-hint">
        {hint}
      </p>
      <p class="wz-count">
        {counter}: {selected.length} de {max}
      </p>
      <div class={compact ? 'wz-options wz-options-compact' : 'wz-options'}>
        {options.map((option) => {
          const checked = selected.includes(option.id);
          return (
            <div key={option.id} class="wz-choice">
              <label class="wz-option">
                <input
                  type="checkbox"
                  name={name}
                  value={option.id}
                  checked={checked}
                  disabled={option.disabled || (full && !checked)}
                  aria-describedby={option.detail ? `${name}-${option.id}-detail` : undefined}
                  onChange={() => onToggle(option.id)}
                />
                <OptionBody name={name} option={option} />
              </label>
              {option.extra}
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

export function SelectField({
  id,
  label,
  value,
  options,
  empty,
  required,
  hint,
  onChange,
}: {
  readonly id: string;
  readonly label: string;
  readonly value: string | null;
  readonly options: readonly {
    readonly id: string;
    readonly label: string;
    readonly disabled?: boolean;
  }[];
  /** The text of the choice that leaves the field without a value. */
  readonly empty: string;
  /** For a field that cannot be left empty once it has a value: the empty choice goes away. */
  readonly required?: boolean;
  readonly hint?: string;
  readonly onChange: (id: string | null) => void;
}) {
  return (
    <div class="wz-field">
      <label for={id}>{label}</label>
      {hint ? (
        <p id={`${id}-hint`} class="wz-hint">
          {hint}
        </p>
      ) : null}
      <select
        class="control"
        id={id}
        value={value ?? ''}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(event) =>
          onChange(event.currentTarget.value === '' ? null : event.currentTarget.value)
        }
      >
        {required && value !== null ? null : <option value="">{empty}</option>}
        {options.map((option) => (
          <option key={option.id} value={option.id} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Notice({ children }: { readonly children: ComponentChildren }) {
  return <p class="wz-notice">{children}</p>;
}

export function TextAreaField({
  id,
  label,
  value,
  maxLength,
  hint,
  onInput,
}: {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly maxLength: number;
  readonly hint: string;
  readonly onInput: (value: string) => void;
}) {
  return (
    <div class="wz-field">
      <label for={id}>{label}</label>
      <p id={`${id}-hint`} class="wz-hint">
        {hint}
      </p>
      <textarea
        id={id}
        rows={3}
        value={value}
        maxLength={maxLength}
        aria-describedby={`${id}-hint`}
        onInput={(event) => onInput(event.currentTarget.value)}
      />
    </div>
  );
}
