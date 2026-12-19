import type { RefObject } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * Makes a box modal for the keyboard: the focus starts on `first`, stays inside while the box is there and goes
 * back to where it was when it leaves; Escape cancels. The box has at least one control.
 */
export function useModal(first: RefObject<HTMLElement | null>, onCancel: () => void) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const before = document.activeElement;
    (first.current as HTMLElement).focus();
    return () => {
      if (before instanceof HTMLElement) before.focus();
    };
  }, []);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      onCancel();
      return;
    }
    if (event.key !== 'Tab') return;
    const controls = [
      ...(box.current as HTMLDivElement).querySelectorAll<HTMLElement>(FOCUSABLE),
    ].filter((control) => !control.hasAttribute('disabled'));
    const start = controls[0] as HTMLElement;
    const end = controls[controls.length - 1] as HTMLElement;
    if (event.shiftKey && document.activeElement === start) {
      event.preventDefault();
      end.focus();
    } else if (!event.shiftKey && document.activeElement === end) {
      event.preventDefault();
      start.focus();
    }
  };

  return { box, onKeyDown };
}
