import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { MENU_WIDTH } from '../../application/board/table/menuPosition';

type Props = {
  /** In pixels of the stage. */
  at: { left: number; top: number };
  /** `open` asks to open the door as well as find it. */
  onChoose(open: boolean): void;
  onDismiss(): void;
};

const ENTRIES = [
  { label: 'Descubrir la puerta secreta', open: false },
  { label: 'Descubrir y abrir', open: true },
] as const;

/** Holds the focus while open and moves it with the arrows. */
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
