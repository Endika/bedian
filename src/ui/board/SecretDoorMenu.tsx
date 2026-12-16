import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { MENU_WIDTH } from '../../application/board/table/menuPosition';

type Props = {
  /** Where the menu opens, in pixels of the stage. */
  at: { left: number; top: number };
  /** `open` asks to open the door as well as to find it. */
  onChoose(open: boolean): void;
  /** Escape, Tab or a press elsewhere: out of the menu without choosing. */
  onDismiss(): void;
};

const ENTRIES = [
  { label: 'Descubrir la puerta secreta', open: false },
  { label: 'Descubrir y abrir', open: true },
] as const;

/**
 * The choice that the game master has when touching a secret door: find it, or find it and open it.
 * It holds the focus while it is open and moves it with the arrows, as the menu of a token does.
 */
export function SecretDoorMenu({ at, onChoose, onDismiss }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const latest = useRef(onDismiss);
  latest.current = onDismiss;

  useLayoutEffect(() => {
    const first = (root.current as HTMLDivElement).querySelector('[role="menuitem"]');
    (first as HTMLButtonElement).focus();
  }, []);

  useEffect(() => {
    const menu = root.current as HTMLDivElement;
    const away = (event: PointerEvent) => {
      if (!menu.contains(event.target as Node)) latest.current();
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      latest.current();
    };
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('keydown', onEscape);
    };
  }, []);

  const goTo = (index: number) => {
    const items = (root.current as HTMLDivElement).querySelectorAll('[role="menuitem"]');
    (items[index] as HTMLElement).focus();
    setActive(index);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Tab') {
      event.preventDefault();
      onDismiss();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      goTo((active + 1) % ENTRIES.length);
    }
  };

  return (
    <div
      ref={root}
      class="token-menu"
      style={{ left: `${at.left}px`, top: `${at.top}px`, width: `${MENU_WIDTH}px` }}
    >
      <div role="menu" aria-label="Puerta secreta" onKeyDown={onKeyDown}>
        {ENTRIES.map((entry, index) => (
          <button
            key={entry.label}
            type="button"
            role="menuitem"
            tabIndex={index === active ? 0 : -1}
            class="token-menu-item"
            onFocus={() => setActive(index)}
            onClick={() => onChoose(entry.open)}
          >
            {entry.label}
          </button>
        ))}
      </div>
    </div>
  );
}
