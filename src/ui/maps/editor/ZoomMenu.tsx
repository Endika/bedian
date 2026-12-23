import { useEffect, useRef, useState } from 'preact/hooks';
import { MAX_CELL_PX, MIN_CELL_PX, zoomPercent } from '../../../application/board/editor/viewport';
import { EditorIcon } from '../icons';

type Props = {
  cellPx: number;
  onStep(by: -1 | 1): void;
  onFit(): void;
};

/** Closer, further and the whole plan; on a small screen, behind a button. */
export function ZoomMenu({ cellPx, onStep, onFit }: Props) {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!(event.target as Element).closest('.zoom-menu')) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  return (
    <div class="zoom-menu">
      <button
        type="button"
        class="icon-button zoom-toggle"
        ref={toggle}
        aria-label="Zoom"
        aria-expanded={open}
        aria-controls="map-zoom"
        onClick={() => setOpen(!open)}
      >
        <EditorIcon name="zoomIn" />
      </button>
      <fieldset
        class="bar-group zoom-group"
        id="map-zoom"
        data-open={open ? 'true' : undefined}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || !open) return;
          event.preventDefault();
          setOpen(false);
          (toggle.current as HTMLButtonElement).focus();
        }}
      >
        <legend class="visually-hidden">Zoom</legend>
        <button
          type="button"
          class="icon-button"
          aria-label="Alejar"
          aria-disabled={cellPx <= MIN_CELL_PX ? 'true' : undefined}
          aria-keyshortcuts="-"
          data-tip="Alejar · −"
          onClick={() => cellPx > MIN_CELL_PX && onStep(-1)}
        >
          <EditorIcon name="zoomOut" />
        </button>
        <output class="zoom-readout" aria-label="Zoom">
          {zoomPercent(cellPx)} %
        </output>
        <button
          type="button"
          class="icon-button"
          aria-label="Acercar"
          aria-disabled={cellPx >= MAX_CELL_PX ? 'true' : undefined}
          aria-keyshortcuts="+"
          data-tip="Acercar · +"
          onClick={() => cellPx < MAX_CELL_PX && onStep(1)}
        >
          <EditorIcon name="zoomIn" />
        </button>
        <button
          type="button"
          class="icon-button"
          aria-label="Ajustar"
          aria-keyshortcuts="0"
          data-tip="Ver todo el plano · 0"
          onClick={onFit}
        >
          <EditorIcon name="fit" />
        </button>
      </fieldset>
    </div>
  );
}
