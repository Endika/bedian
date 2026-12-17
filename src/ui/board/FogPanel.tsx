import { useState } from 'preact/hooks';
import type { FogMode } from '../../application/board/BoardGateway';
import { FOG_HINT, FOG_LABELS } from '../../application/board/table/tableMessages';
import { BRUSH_SIZES, type BrushSize } from '../../domain/board/fog/brush';

type Props = {
  mode: FogMode;
  size: BrushSize;
  marked: number;
  onMode(mode: FogMode): void;
  onSize(size: BrushSize): void;
  onApply(): void;
  onClose(): void;
};

const MODES: readonly FogMode[] = ['cover', 'reveal'];

/** The controls of the fog brush: what it does, how wide it is, and a button for those who cannot drag. The explanation is one tap away so the panel leaves the board free. */
export function FogPanel({ mode, size, marked, onMode, onSize, onApply, onClose }: Props) {
  const [explained, setExplained] = useState(false);
  return (
    <fieldset class="table-fog-bar">
      <legend class="visually-hidden">Pincel de niebla</legend>
      <div class="table-fog-row">
        {MODES.map((option) => (
          <button
            key={option}
            type="button"
            class="tool"
            aria-pressed={mode === option}
            onClick={() => onMode(option)}
          >
            {FOG_LABELS[option]}
          </button>
        ))}
        <span class="table-fog-sizes">
          {BRUSH_SIZES.map((option) => (
            <button
              key={option}
              type="button"
              class="tool"
              aria-label={`Pincel de ${option} por ${option}`}
              aria-pressed={size === option}
              onClick={() => onSize(option)}
            >
              {option}
            </button>
          ))}
        </span>
      </div>
      <div class="table-fog-row">
        <button
          type="button"
          class="button"
          aria-disabled={marked === 0 ? 'true' : undefined}
          onClick={onApply}
        >
          Aplicar
        </button>
        <button
          type="button"
          class="button button-quiet"
          aria-expanded={explained}
          aria-controls="fog-hint"
          onClick={() => setExplained(!explained)}
        >
          Ayuda
        </button>
        <button type="button" class="button button-quiet" onClick={onClose}>
          Cerrar
        </button>
      </div>
      {explained ? (
        <p id="fog-hint" class="form-note table-fog-hint">
          {FOG_HINT}
        </p>
      ) : null}
    </fieldset>
  );
}
