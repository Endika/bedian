import type { RefObject } from 'preact';
import { useEffect } from 'preact/hooks';

const HEADER_VAR = '--dossier-header-h';
const BAR_VAR = '--dossier-bar-h';
const CHIPS_VAR = '--dossier-chips-h';

/**
 * Tells the page how tall the sticky header, the bar of chips and the sticky bar are, so that a field the keyboard
 * reaches is scrolled clear of both and not left behind one of them.
 */
export function useStickyOffsets(
  bar: RefObject<HTMLElement | null>,
  chips: RefObject<HTMLElement | null>,
  active: boolean,
): void {
  useEffect(() => {
    if (!active) return;
    const root = document.documentElement;
    const header = document.querySelector('.shell-header') as HTMLElement;
    const barNow = bar.current as HTMLElement;
    const chipsNow = chips.current as HTMLElement;
    const measure = () => {
      root.style.setProperty(HEADER_VAR, `${header.offsetHeight}px`);
      root.style.setProperty(BAR_VAR, `${barNow.offsetHeight}px`);
      root.style.setProperty(CHIPS_VAR, `${chipsNow.offsetHeight}px`);
    };
    measure();
    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    observer.observe(barNow);
    observer.observe(chipsNow);
    return () => {
      observer.disconnect();
      root.style.removeProperty(HEADER_VAR);
      root.style.removeProperty(BAR_VAR);
      root.style.removeProperty(CHIPS_VAR);
    };
  }, [bar, chips, active]);
}

/**
 * The browser leaves a field half hidden when it is half in view, even with `scroll-padding`: a field
 * that gets the focus is brought clear of the bar and the header, as far as the padding says.
 */
export function useScrollFocusedFieldClear(): void {
  useEffect(() => {
    const clear = (event: FocusEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest('.dossier') && !target.closest('.dossier-bar')) {
        target.scrollIntoView?.({ block: 'nearest' });
      }
    };
    document.addEventListener('focusin', clear);
    return () => document.removeEventListener('focusin', clear);
  }, []);
}
