import { useServices } from '../../services/ServicesProvider';

type Props = { value: string | null; onChange(portrait: string | null): void };

/** The stock portrait somebody wears on the board, or none for their initial. */
export function PortraitField({ value, onChange }: Props) {
  const { illustrations } = useServices();
  return (
    <label class="field">
      Retrato
      <select value={value ?? ''} onChange={(event) => onChange(event.currentTarget.value || null)}>
        <option value="">Sin retrato</option>
        {illustrations.people.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
