export function Tick({
  label,
  checked,
  onChange,
  danger = false,
}: {
  label: string;
  checked: boolean;
  onChange(checked: boolean): void;
  danger?: boolean;
}) {
  return (
    <label class={danger ? 'rest-kind rest-confirm-death' : 'rest-kind'}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
      {label}
    </label>
  );
}
