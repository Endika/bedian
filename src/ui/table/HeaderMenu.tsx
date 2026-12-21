import type { ComponentChildren } from 'preact';
import { useEffect, useId, useRef, useState } from 'preact/hooks';

export type MenuHandle = {
  open: boolean;
  /** Closes the menu; the focus goes back to its button unless `refocus` is false. */
  close(refocus?: boolean): void;
  focusButton(): void;
};

type Props = {
  label: string;
  /**
   * Its content, always called: what has to go on working while the menu is shut (a dialog, a status, a
   * notice that opens by itself) stays mounted, and shows its entries only while `open`.
   */
  children(menu: MenuHandle): ComponentChildren;
};

const MODAL = '[aria-modal="true"], [role="dialog"]';

/**
 * A button that shows or hides a list of the things the person can do at the table: a disclosure, so it
 * says whether it is open, Escape shuts it and gives the focus back, and so does pressing anywhere else.
 * Its things are real buttons and links in a list, reached with Tab.
 */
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
