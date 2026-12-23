import type { ComponentChildren } from 'preact';

type Named = { id: string; name: string };

/** The names to choose from, after what is said when there is none chosen. */
export const Options = ({ none, of }: { none: string; of: readonly Named[] }) => (
  <>
    <option value="">{none}</option>
    {of.map(({ id, name }) => (
      <option key={id} value={id}>
        {name}
      </option>
    ))}
  </>
);

export const Select = ({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange(value: string): void;
  children: ComponentChildren;
}) => (
  <label>
    {label}
    <select class="control" value={value} onChange={(event) => onChange(event.currentTarget.value)}>
      {children}
    </select>
  </label>
);

export const TextInput = ({
  label,
  value,
  maxLength,
  inputMode,
  onInput,
}: {
  label: string;
  value: string;
  maxLength: number;
  inputMode?: 'numeric';
  onInput(value: string): void;
}) => (
  <label>
    {label}
    <input
      type="text"
      autocomplete="off"
      class="control"
      value={value}
      maxLength={maxLength}
      onInput={(event) => onInput(event.currentTarget.value)}
      {...(inputMode && { inputMode })}
    />
  </label>
);

export const Check = ({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange(checked: boolean): void;
}) => (
  <label class="token-menu-check">
    <input
      type="checkbox"
      checked={checked}
      onChange={(event) => onChange(event.currentTarget.checked)}
    />{' '}
    {label}
  </label>
);

export const Notice = ({ children }: { children: ComponentChildren }) => (
  <p class="token-menu-notice">{children}</p>
);

export const ListButton = ({
  children,
  disabled = false,
  onClick,
}: {
  children: ComponentChildren;
  disabled?: boolean;
  onClick(): void;
}) => (
  <li>
    <button
      type="button"
      class="token-menu-item token-menu-wrap"
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  </li>
);

/** A form of the menu of a creature, with the button that goes on. */
export const ActForm = ({
  children,
  submit,
  disabled = false,
  onSubmit,
}: {
  children: ComponentChildren;
  submit: string;
  disabled?: boolean;
  onSubmit(): void;
}) => (
  <form
    class="token-menu-acts-form"
    onSubmit={(event) => {
      event.preventDefault();
      onSubmit();
    }}
  >
    {children}
    <button type="submit" class="button" disabled={disabled}>
      {submit}
    </button>
  </form>
);
