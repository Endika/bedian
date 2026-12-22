import { useMemo, useState } from 'preact/hooks';
import type { AddableItem, Addables } from '../../../../application/character/sheet/addItem';
import type { RuleProfile } from '../../../../domain/rules/RuleProfile';
import { SelectField } from '../controls';

/** Picks an item of the catalogue, or a spell, by words of its name; what is picked stays in the list whatever is searched next. */
export function ItemPicker({
  id,
  label,
  searchLabel,
  empty,
  profile,
  find,
  value,
  onChange,
}: {
  /** What the ids of the fields start with. */
  readonly id: string;
  readonly label: string;
  readonly searchLabel: string;
  readonly empty: string;
  readonly profile: RuleProfile;
  /** Which ones there are for the words typed. */
  readonly find: (profile: RuleProfile, query: string) => Addables;
  readonly value: AddableItem | null;
  readonly onChange: (item: AddableItem | null) => void;
}) {
  const [search, setSearch] = useState('');
  const { items, total } = useMemo(() => find(profile, search), [find, profile, search]);
  const options =
    value === null || items.some((item) => item.id === value.id) ? items : [value, ...items];
  return (
    <>
      <div class="wz-field">
        <label for={`${id}-search`}>{searchLabel}</label>
        <input
          id={`${id}-search`}
          type="search"
          autocomplete="off"
          value={search}
          onInput={(event) => setSearch(event.currentTarget.value)}
        />
      </div>
      <p class="wz-hint" role="status">
        {total === 0
          ? 'Nada con ese nombre en el catálogo.'
          : `Mostrando ${items.length} de ${total}.`}
      </p>
      <SelectField
        id={`${id}-item`}
        label={label}
        value={value === null ? null : value.id}
        empty={empty}
        options={options}
        onChange={(chosen) => onChange(options.find((item) => item.id === chosen) ?? null)}
      />
    </>
  );
}
