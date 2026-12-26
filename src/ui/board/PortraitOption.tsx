import { useServices } from '../services/ServicesProvider';

type Props = {
  /** Name of the radio group. */
  group: string;
  option: { id: string; name: string };
  checked: boolean;
  onPick(): void;
};

export function PortraitOption({ group, option, checked, onPick }: Props) {
  const { illustrations } = useServices();
  return (
    <label class="disguise-option" title={option.name}>
      <input
        type="radio"
        name={group}
        class="visually-hidden"
        checked={checked}
        onChange={onPick}
      />
      <img src={illustrations.portrait(option.id) ?? undefined} alt={option.name} loading="lazy" />
    </label>
  );
}
