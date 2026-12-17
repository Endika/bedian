import './forms.css';

type FieldProps = {
  id: string;
  label: string;
  type: 'text' | 'email' | 'password';
  value: string;
  autocomplete: string;
  error: string | undefined;
  maxLength?: number;
  placeholder?: string;
  title?: string;
  onInput(value: string): void;
};

export function Field({
  id,
  label,
  type,
  value,
  autocomplete,
  error,
  maxLength,
  placeholder,
  title,
  onInput,
}: FieldProps) {
  const errorId = `${id}-error`;
  return (
    <div class="field">
      <label for={id}>{label}</label>
      <input
        id={id}
        type={type as 'text'}
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        title={title}
        autocomplete={autocomplete}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? errorId : undefined}
        onInput={(event) => onInput(event.currentTarget.value)}
      />
      {error ? (
        <p id={errorId} class="field-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
