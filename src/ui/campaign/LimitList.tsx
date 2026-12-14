import { useRef, useState } from 'preact/hooks';
import {
  DEFAULT_TABLE_SETTINGS,
  MAX_LIMITS,
  normalizeLimits,
  validateTableSettings,
} from '../../domain/campaign/tableSettings';
import { issueMessage } from './settingsDraft';
import './settings.css';

const REPEATED_MESSAGE = 'Ese tema ya está en la lista: con una vez basta.';

type LimitListProps = {
  field: 'lines' | 'veils';
  legend: string;
  hint: string;
  items: readonly string[];
  readOnly: boolean;
  onChange(items: readonly string[]): void;
};

export function LimitList({ field, legend, hint, items, readOnly, onChange }: LimitListProps) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const input = useRef<HTMLInputElement>(null);
  const inputId = `${field}-input`;
  const hintId = `${field}-hint`;
  const errorId = `${field}-error`;
  const full = items.length >= MAX_LIMITS;

  const add = () => {
    const [next] = normalizeLimits([text]);
    setText('');
    setError(undefined);
    if (next === undefined) return;
    const issues = validateTableSettings({ ...DEFAULT_TABLE_SETTINGS, [field]: [...items, next] });
    const problem = items.includes(next) ? REPEATED_MESSAGE : issues[0] && issueMessage(issues[0]);
    if (problem) {
      setText(next);
      setError(problem);
      input.current?.focus();
      return;
    }
    onChange([...items, next]);
  };

  const remove = (item: string) => {
    setError(undefined);
    onChange(items.filter((known) => known !== item));
    input.current?.focus();
  };

  return (
    <fieldset class="settings-group" disabled={readOnly}>
      <legend>{legend}</legend>
      <p id={hintId} class="form-note">
        {hint}
      </p>
      {items.length > 0 ? (
        <ul class="limit-items">
          {items.map((item) => (
            <li key={item}>
              <span>{item}</span>
              <button
                class="button button-quiet"
                type="button"
                aria-label={`Quitar «${item}»`}
                onClick={() => remove(item)}
              >
                Quitar
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div class="field">
        <label for={inputId}>Nuevo tema</label>
        <div class="limit-add">
          <input
            ref={input}
            id={inputId}
            type="text"
            value={text}
            autocomplete="off"
            aria-describedby={error ? `${hintId} ${errorId}` : hintId}
            aria-invalid={error ? 'true' : undefined}
            onInput={(event) => setText(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              if (!full) add();
            }}
          />
          <button class="button" type="button" disabled={full} onClick={add}>
            Añadir
          </button>
        </div>
        {error ? (
          <p id={errorId} class="field-error">
            {error}
          </p>
        ) : null}
        {full ? <p class="form-note">La lista está llena.</p> : null}
      </div>
    </fieldset>
  );
}
