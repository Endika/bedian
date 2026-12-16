import { useEffect, useRef, useState } from 'preact/hooks';

export type ComboOption = { id: string; label: string; detail?: string };

type Props = {
  id: string;
  label: string;
  hint?: string;
  query: string;
  options: readonly ComboOption[];
  /** What is said below the list when the query is not empty: how many there are, or that none are. */
  summary: string;
  disabled?: boolean;
  onQuery(query: string): void;
  onPick(option: ComboOption): void;
};

/** A search box with a list of results to pick from, driven by the keyboard (arrows, enter, escape). */
export function Combobox({
  id,
  label,
  hint,
  query,
  options,
  summary,
  disabled,
  onQuery,
  onPick,
}: Props) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const list = useRef<HTMLDivElement>(null);
  const listId = `${id}-list`;
  const hintId = `${id}-hint`;
  const shown = open && query.trim() !== '';
  const optionId = (index: number) => `${id}-option-${index}`;

  useEffect(() => {
    if (shown) list.current?.scrollIntoView?.({ block: 'nearest' });
  }, [shown, options.length]);

  const pick = (option: ComboOption) => {
    onPick(option);
    onQuery('');
    setActive(-1);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((now) =>
        options.length === 0 ? -1 : (now + step + options.length) % options.length,
      );
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const option = options[active];
      if (shown && option) pick(option);
    } else if (event.key === 'Escape' && shown) {
      event.preventDefault();
      setOpen(false);
      setActive(-1);
    }
  };

  return (
    <div class="field dossier-combo">
      <label for={id}>{label}</label>
      {hint ? (
        <small id={hintId} class="dossier-hint">
          {hint}
        </small>
      ) : null}
      <input
        id={id}
        type="text"
        role="combobox"
        autocomplete="off"
        aria-expanded={shown}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={shown && active >= 0 ? optionId(active) : undefined}
        aria-describedby={hint ? hintId : undefined}
        disabled={disabled}
        value={query}
        onInput={(event) => {
          onQuery(event.currentTarget.value);
          setOpen(true);
          setActive(-1);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
      />
      <div
        ref={list}
        id={listId}
        class="dossier-combo-list"
        role="listbox"
        aria-label={label}
        hidden={!shown}
      >
        {(shown ? options : []).map((option, index) => (
          // biome-ignore lint/a11y/useKeyWithClickEvents lint/a11y/useFocusableInteractive: the focus stays in the search box, which moves through the options with aria-activedescendant
          <div
            key={option.id}
            id={optionId(index)}
            role="option"
            aria-selected={index === active}
            class="dossier-combo-option"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => pick(option)}
          >
            <span>{option.label}</span>
            {option.detail ? <span class="dossier-combo-detail">{option.detail}</span> : null}
          </div>
        ))}
      </div>
      <p class="dossier-hint" aria-live="polite">
        {shown ? summary : ''}
      </p>
    </div>
  );
}
