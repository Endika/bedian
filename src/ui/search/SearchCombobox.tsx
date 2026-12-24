import type { ComponentChildren } from 'preact';
import { useEffect, useId, useMemo, useRef, useState } from 'preact/hooks';
import './searchCombobox.css';
import { rankMatches } from '../../application/search/rankMatches';

type Props<T> = {
  label: string;
  /** Said to screen readers after the label, e.g. whose list this is. */
  hiddenLabel?: string | undefined;
  /** What the empty box says to do. */
  placeholder?: string | undefined;
  items: readonly T[];
  keyOf(item: T): string;
  textOf(item: T): string;
  /** What an option shows besides its name: an icon and a second line. */
  describe(item: T): { icon?: string | undefined; detail?: string | undefined };
  selectedKey?: string | null | undefined;
  limit?: number | undefined;
  disabled?: boolean | undefined;
  /** Empties the box after a pick instead of showing the name picked. */
  clearOnPick?: boolean | undefined;
  /** The text of the box when the caller owns it; with `onQuery` to hear what is typed. */
  query?: string | undefined;
  onQuery?: ((text: string) => void) | undefined;
  onPick(item: T): void;
};

const hint = (shown: number, total: number): string => {
  if (total === 0) return 'Sin resultados';
  return total > shown ? `Mostrando ${shown} de ${total}: escribe para afinar.` : '';
};

const NONE = -1;

/** A search box with a list of results under it that is walked with the arrow keys and picked with Enter or a tap. */
export function SearchCombobox<T>({
  label,
  hiddenLabel,
  placeholder,
  items,
  keyOf,
  textOf,
  describe,
  selectedKey = null,
  limit,
  disabled = false,
  clearOnPick = false,
  query: given,
  onQuery,
  onPick,
}: Props<T>): ComponentChildren {
  const id = useId();
  const [own, setOwn] = useState('');
  const query = given ?? own;
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(NONE);
  const byKeyboard = useRef(false);
  // textOf only reads the item: a new function each render must not rank again.
  const { shown, total } = useMemo(
    () => rankMatches(items, query, textOf, limit),
    [items, query, limit],
  );
  const listing = open && shown.length > 0;
  const active = highlighted < shown.length ? highlighted : NONE;
  const optionId = (index: number) => `${id}-option-${index}`;

  useEffect(() => {
    if (listing && byKeyboard.current) {
      document.getElementById(optionId(active))?.scrollIntoView({ block: 'nearest' });
    }
  });

  const write = (text: string) => {
    setOwn(text);
    onQuery?.(text);
  };
  const pick = (item: T) => {
    write(clearOnPick ? '' : textOf(item));
    setOpen(false);
    setHighlighted(NONE);
    onPick(item);
  };
  const walk = (key: 'ArrowDown' | 'ArrowUp') => {
    byKeyboard.current = true;
    const down = key === 'ArrowDown';
    const from = active === NONE ? (down ? NONE : shown.length) : active;
    setHighlighted((from + (down ? 1 : -1) + shown.length) % shown.length);
  };
  const press = (key: string) => {
    if (key === 'Enter') {
      if (listing && active !== NONE) pick(shown[active] as T);
      return true;
    }
    if (key === 'Escape') {
      setOpen(false);
      return open;
    }
    if (key !== 'ArrowDown' && key !== 'ArrowUp') return false;
    if (!listing) setOpen(true);
    else walk(key);
    return true;
  };

  return (
    <div class="search-combobox">
      <label for={`${id}-input`}>
        {hiddenLabel ? `${label} ` : label}
        {hiddenLabel ? <span class="visually-hidden">{hiddenLabel}</span> : null}
      </label>
      <input
        id={`${id}-input`}
        class="control"
        type="text"
        role="combobox"
        autocomplete="off"
        placeholder={placeholder}
        disabled={disabled}
        aria-expanded={listing}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={listing && active !== NONE ? optionId(active) : undefined}
        value={query}
        onInput={(event) => {
          byKeyboard.current = false;
          write(event.currentTarget.value);
          setHighlighted(0);
          setOpen(true);
        }}
        onFocus={() => {
          setHighlighted(NONE);
          setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => {
          if (press(event.key)) event.preventDefault();
        }}
      />
      <div
        class="search-combobox-list"
        id={`${id}-list`}
        role="listbox"
        aria-label={hiddenLabel ? `${label} ${hiddenLabel}` : label}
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
              onMouseEnter={() => {
                byKeyboard.current = false;
                setHighlighted(index);
              }}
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
