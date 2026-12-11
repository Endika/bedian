import { useEffect, useRef } from 'preact/hooks';

export const FLAT_SETTLE_MS = 300;

type FlatDieProps = {
  sides: number;
  /** The number to show; null while the server has not answered yet. */
  label: string | null;
  onSettled?: (() => void) | undefined;
};

/** The die without WebGL or motion: its number and a short fade. The log is what announces the result. */
export function FlatDie({ sides, label, onSettled }: FlatDieProps) {
  const settled = useRef(onSettled);
  settled.current = onSettled;

  useEffect(() => {
    if (label === null) return;
    const timer = setTimeout(() => settled.current?.(), FLAT_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [label]);

  return (
    <div class="flat-die" data-waiting={label === null ? 'true' : undefined} aria-hidden="true">
      <span class="flat-die-sides">d{sides}</span>
      <span class="flat-die-value">{label ?? '?'}</span>
    </div>
  );
}
