import type { ComponentChildren } from 'preact';
import { useId, useState } from 'preact/hooks';
import './searchCombobox.css';
import { rankMatches } from '../../application/search/rankMatches';

type Props<T> = {
  label: string;
  items: readonly T[];
  keyOf(item: T): string;
  textOf(item: T): string;
  /** What an option shows besides its name: an icon and a second line. */
  describe(item: T): { icon?: string | undefined; detail?: string | undefined };
  selectedKey?: string | null | undefined;
  limit?: number | undefined;
  disabled?: boolean | undefined;
  onPick(item: T): void;
};

const hint = (shown: number, total: number): string => {
  if (total === 0) return 'Sin resultados';
  return total > shown ? `Mostrando ${shown} de ${total}: escribe para afinar.` : '';
};

const STEP = { ArrowDown: 1, ArrowUp: -1 } as const;

/** A search box with a list of results under it that is walked with the arrow keys and picked with Enter or a tap. */
export function SearchCombobox<T>({
  label,
  items,
  keyOf,
  textOf,
  describe,
  selectedKey = null,
  limit,
  disabled = false,
  onPick,
}: Props<T>): ComponentChildren {
  const id = useId();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const { shown, total } = rankMatches(items, query, textOf, limit);
  const listing = open && shown.length > 0;
  const optionId = (index: number) => `${id}-option-${index}`;

  const pick = (item: T) => {
    setQuery(textOf(item));
    setOpen(false);
    onPick(item);
  };
  const type = (text: string) => {
    setQuery(text);
    setActive(0);
    setOpen(true);
  };
  const press = (key: string) => {
    if (key === 'Escape') {
      setOpen(false);
      return true;
    }
    if (key === 'Enter') {
      if (listing) pick(shown[active] as T);
      return listing;
    }
    if (key !== 'ArrowDown' && key !== 'ArrowUp') return false;
    if (!open) setOpen(true);
    else setActive((active + STEP[key] + shown.length) % shown.length);
    return true;
  };

  return (
    <div class="search-combobox">
      <label for={`${id}-input`}>{label}</label>
      <input
        id={`${id}-input`}
        class="control"
        type="text"
        role="combobox"
        autocomplete="off"
        disabled={disabled}
        aria-expanded={listing}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={listing ? optionId(active) : undefined}
        value={query}
        onInput={(event) => type(event.currentTarget.value)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => {
          if (press(event.key)) event.preventDefault();
        }}
      />
      <div
        class="search-combobox-list"
        id={`${id}-list`}
        role="listbox"
        aria-label={label}
        hidden={!listing}
      >
        {shown.map((item, index) => {
          const { icon, detail } = describe(item);
          return (
            // biome-ignore lint/a11y/useKeyWithClickEvents: the keys are handled by the input that owns the list through aria-activedescendant
            <div
              key={keyOf(item)}
              id={optionId(index)}
              role="option"
              tabIndex={-1}
              class="search-combobox-option"
              aria-selected={keyOf(item) === selectedKey}
              data-active={index === active}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActive(index)}
              onClick={() => pick(item)}
            >
              {icon ? (
                <img class="search-combobox-icon" src={icon} alt="" width="24" height="24" />
              ) : null}
              <span class="search-combobox-name">{textOf(item)}</span>
              {detail ? <span class="search-combobox-detail">{detail}</span> : null}
            </div>
          );
        })}
      </div>
      <p class="form-note search-combobox-hint" role="status">
        {open ? hint(shown.length, total) : ''}
      </p>
    </div>
  );
}
