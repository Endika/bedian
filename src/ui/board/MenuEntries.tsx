import { useRef, useState } from 'preact/hooks';
import type { MenuEntry } from '../../application/board/table/tokenMenu';

type Props = {
  label: string;
  entries: readonly MenuEntry[];
  notice: string | null;
  onChoose(entry: MenuEntry): void;
  /** Tab leaves the menu. */
  onLeave(): void;
};

/** What can be done with a token, gone through with the arrows as in any menu. */
export function MenuEntries({ label, entries, notice, onChoose, onLeave }: Props) {
  const list = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Tab') {
      event.preventDefault();
      onLeave();
      return;
    }
    const target = {
      ArrowDown: (active + 1) % entries.length,
      ArrowUp: (active - 1 + entries.length) % entries.length,
      Home: 0,
      End: entries.length - 1,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    list.current?.querySelectorAll<HTMLElement>('[role="menuitem"]')[target]?.focus();
    setActive(target);
  };

  return (
    <>
      {notice ? (
        <p id="token-menu-notice" class="token-menu-notice">
          {notice}
        </p>
      ) : null}
      <div
        ref={list}
        role="menu"
        aria-label={`Ficha de ${label}`}
        aria-describedby={notice ? 'token-menu-notice' : undefined}
        onKeyDown={onKeyDown}
      >
        {entries.map((entry, index) => (
          <button
            key={entry.id}
            type="button"
            role="menuitem"
            tabIndex={index === active ? 0 : -1}
            class="token-menu-item"
            data-danger={entry.command.kind === 'remove' ? 'true' : undefined}
            onFocus={() => setActive(index)}
            onClick={() => onChoose(entry)}
          >
            {entry.label}
          </button>
        ))}
      </div>
    </>
  );
}
