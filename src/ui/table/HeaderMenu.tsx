import type { ComponentChildren } from 'preact';
import { useEffect, useId, useRef, useState } from 'preact/hooks';

export type MenuHandle = {
  open: boolean;
  /** `refocus: false` leaves the focus where it is. */
  close(refocus?: boolean): void;
  focusButton(): void;
};

type Props = {
  label: string;
  /** Always called, so that dialogs and notices keep working while the menu is shut; entries show only while `open`. */
  children(menu: MenuHandle): ComponentChildren;
};

const MODAL = '[aria-modal="true"], [role="dialog"]';

/** A disclosure, not a menu role: real buttons and links reached with Tab; Escape and pressing outside shut it. */
export function HeaderMenu({ label, children }: Props) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    (
      (root.current as HTMLDivElement).querySelector(
        '.table-menu a, .table-menu button',
      ) as HTMLElement
    ).focus();
    const outside = (event: PointerEvent) => {
      if (!(root.current as HTMLDivElement).contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const focusButton = () => (button.current as HTMLButtonElement).focus();
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) focusButton();
  };

  return (
    <div class="table-menu-root" ref={root}>
      <button
        ref={button}
        type="button"
        class="button button-quiet table-menu-button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
      >
        {label}
      </button>
      <section
        id={panelId}
        class="table-menu"
        data-open={open}
        aria-label={open ? label : undefined}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || event.defaultPrevented) return;
          if ((event.target as Element).closest(MODAL)) return;
          event.preventDefault();
          close();
        }}
      >
        <ul class="table-menu-list">{children({ open, close, focusButton })}</ul>
      </section>
    </div>
  );
}
