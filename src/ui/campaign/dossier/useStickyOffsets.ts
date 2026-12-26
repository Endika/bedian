import type { RefObject } from 'preact';
import { useEffect } from 'preact/hooks';

const HEADER_VAR = '--dossier-header-h';
const BAR_VAR = '--dossier-bar-h';
const CHIPS_VAR = '--dossier-chips-h';

/** So that a field the keyboard reaches is not left behind the header or a sticky bar. */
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

/** Browsers leave a half visible field half hidden even with `scroll-padding`. */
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
