import { useServices } from '../services/ServicesProvider';

type Props = {
  /** The name of the group of radios it is one of. */
  group: string;
  option: { id: string; name: string };
  checked: boolean;
  onPick(): void;
};

/** A stock portrait to pick in a gallery. */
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
