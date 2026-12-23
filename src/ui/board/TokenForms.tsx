import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { BarForm, TypedBar } from '../../application/board/table/tokenBarsMenu';
import { type BorderForm, NEUTRAL_BORDER } from '../../application/board/table/tokenBorderMenu';
import type {
  ConditionsForm,
  TypedConditions,
} from '../../application/board/table/tokenConditionsMenu';
import { type AmountForm, HP_MAX_ASK } from '../../application/board/table/tokenHp';
import { MAX_LABEL_LENGTH } from '../../domain/board/GridMap';
import { MAX_BAR_NAME } from '../../domain/board/tokenBars';

const MAX_DIGITS = 4;

type MenuFormProps = {
  title: string;
  class?: string;
  error?: string | null;
  submit?: string;
  /** Whether there is nothing to send yet. */
  empty?: boolean;
  /** Another way out, between sending and leaving. */
  other?: ComponentChildren;
  onSubmit(): void;
  onBack(): void;
  children: ComponentChildren;
};

function MenuForm({
  title,
  class: className,
  error = null,
  submit = 'Guardar',
  empty = false,
  other = null,
  onSubmit,
  onBack,
  children,
}: MenuFormProps) {
  return (
    <form
      class={className}
      aria-label={title}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {children}
      {error ? (
        <p class="token-menu-notice form-error" role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" class="button" disabled={empty}>
        {submit}
      </button>
      {other}
      <button type="button" class="button button-quiet" onClick={onBack}>
        Cancelar
      </button>
    </form>
  );
}

type FieldProps = {
  label: string;
  value: string;
  maxLength: number;
  numeric?: boolean;
  onInput(value: string): void;
};

function Field({ label, value, maxLength, numeric = false, onInput }: FieldProps) {
  return (
    <label>
      {label}
      <input
        type="text"
        inputMode={numeric ? 'numeric' : undefined}
        autocomplete="off"
        class="control"
        value={value}
        maxLength={maxLength}
        onInput={(event) => onInput(event.currentTarget.value)}
      />
    </label>
  );
}

type FormProps<Form, Typed> = { form: Form; onSend(typed: Typed): void; onBack(): void };

export function AmountFields({
  form,
  onSend,
  onBack,
}: FormProps<AmountForm, { amount: string; max: string }>) {
  const [amount, setAmount] = useState(form.amount);
  const [max, setMax] = useState(form.max);
  return (
    <MenuForm
      title={form.title}
      error={form.error}
      submit="Aplicar"
      onSubmit={() => onSend({ amount, max })}
      onBack={onBack}
    >
      <Field label={form.ask} value={amount} maxLength={MAX_DIGITS} numeric onInput={setAmount} />
      {form.withMax ? (
        <Field label={HP_MAX_ASK} value={max} maxLength={MAX_DIGITS} numeric onInput={setMax} />
      ) : null}
    </MenuForm>
  );
}

export function BarFields({ form, onSend, onBack }: FormProps<BarForm, TypedBar>) {
  const { name, current, max, extra, shown } = form;
  const [typed, setTyped] = useState<TypedBar>({ name, current, max, extra, shown });
  const typing = (field: keyof TypedBar) => (value: string) =>
    setTyped((now) => ({ ...now, [field]: value }));
  return (
    <MenuForm
      title={form.title}
      class="token-menu-bar"
      error={form.error}
      onSubmit={() => onSend(typed)}
      onBack={onBack}
    >
      <Field
        label={`Nombre de la ${form.ask.toLowerCase()}`}
        value={typed.name}
        maxLength={MAX_BAR_NAME}
        onInput={typing('name')}
      />
      <Field
        label="Valor actual (si lo dejas vacío, el máximo)"
        value={typed.current}
        maxLength={MAX_DIGITS}
        numeric
        onInput={typing('current')}
      />
      <Field
        label="Máximo"
        value={typed.max}
        maxLength={MAX_DIGITS}
        numeric
        onInput={typing('max')}
      />
      <Field
        label="Extra por encima del máximo"
        value={typed.extra}
        maxLength={MAX_DIGITS}
        numeric
        onInput={typing('extra')}
      />
      <label class="token-menu-check">
        <input
          type="checkbox"
          checked={typed.shown}
          onChange={(event) => setTyped({ ...typed, shown: event.currentTarget.checked })}
        />{' '}
        La ven todos
      </label>
    </MenuForm>
  );
}

export function ConditionsFields({
  form,
  onSend,
  onBack,
}: FormProps<ConditionsForm, TypedConditions>) {
  const [ids, setIds] = useState<readonly string[]>(() =>
    form.options.filter(({ checked }) => checked).map(({ id }) => id),
  );
  const [exhaustion, setExhaustion] = useState(form.exhaustion);
  return (
    <MenuForm
      title={form.title}
      class="token-menu-conditions"
      onSubmit={() => onSend({ ids, exhaustion })}
      onBack={onBack}
    >
      <fieldset class="token-menu-conditions-list">
        <legend>Condiciones</legend>
        {form.options.map(({ id, name }) => (
          <label key={id} class="token-menu-check">
            <input
              type="checkbox"
              checked={ids.includes(id)}
              onChange={(event) =>
                setIds(
                  event.currentTarget.checked ? [...ids, id] : ids.filter((other) => other !== id),
                )
              }
            />{' '}
            {name}
          </label>
        ))}
      </fieldset>
      <label>
        Cansancio
        <select
          class="control"
          value={exhaustion}
          onChange={(event) => setExhaustion(Number(event.currentTarget.value))}
        >
          {form.levels.map(({ value, name }) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
      </label>
    </MenuForm>
  );
}

export function BorderFields({ form, onSend, onBack }: FormProps<BorderForm, string | null>) {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <MenuForm
      title={form.title}
      class="token-menu-border"
      empty={picked === null}
      onSubmit={() => picked !== null && onSend(picked)}
      onBack={onBack}
      other={
        form.current === null ? null : (
          <button type="button" class="button button-quiet" onClick={() => onSend(null)}>
            Usar el color del bando
          </button>
        )
      }
    >
      <label>
        {form.ask}
        <input
          type="color"
          class="token-menu-color"
          value={picked ?? form.current ?? NEUTRAL_BORDER}
          onInput={(event) => setPicked(event.currentTarget.value)}
        />
      </label>
      <p class="token-menu-notice">
        El bando se sigue viendo en la marca de la esquina de la ficha.
      </p>
    </MenuForm>
  );
}

export function NameFields({ form: label, onSend, onBack }: FormProps<string, string>) {
  const [typed, setTyped] = useState(label);
  return (
    <MenuForm
      title={`Renombrar la ficha de ${label}`}
      onSubmit={() => onSend(typed)}
      onBack={onBack}
    >
      <Field label="Nombre nuevo" value={typed} maxLength={MAX_LABEL_LENGTH} onInput={setTyped} />
    </MenuForm>
  );
}
