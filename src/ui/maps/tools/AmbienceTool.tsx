import {
  AMBIENCE_LABELS,
  INTENSITIES,
  INTENSITY_LABELS,
} from '../../../application/board/ambience/AmbienceLayer';
import type { ToolSettings } from '../../../application/board/editor/tools';
import { AMBIENCE_KINDS } from '../../../domain/board/GridMap';

type Props = {
  settings: ToolSettings;
  onChange(settings: ToolSettings): void;
};

export function AmbienceTool({ settings, onChange }: Props) {
  const erasing = settings.ambienceMode === 'erase';
  return (
    <>
      <fieldset class="tool-group">
        <legend class="visually-hidden">Tipo de ambiente</legend>
        {AMBIENCE_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            class="tool"
            aria-pressed={settings.ambienceKind === kind}
            onClick={() => onChange({ ...settings, ambienceKind: kind })}
          >
            {AMBIENCE_LABELS[kind]}
          </button>
        ))}
      </fieldset>
      <fieldset class="tool-group">
        <legend class="visually-hidden">Intensidad</legend>
        {INTENSITIES.map((intensity) => (
          <button
            key={intensity}
            type="button"
            class="tool"
            aria-pressed={settings.ambienceIntensity === intensity}
            aria-disabled={erasing}
            onClick={() => !erasing && onChange({ ...settings, ambienceIntensity: intensity })}
          >
            {INTENSITY_LABELS[intensity]}
          </button>
        ))}
      </fieldset>
      <fieldset class="tool-group">
        <legend class="visually-hidden">Modo del ambiente</legend>
        <button
          type="button"
          class="tool"
          aria-pressed={!erasing}
          onClick={() => onChange({ ...settings, ambienceMode: 'paint' })}
        >
          Pintar casillas
        </button>
        <button
          type="button"
          class="tool"
          aria-pressed={erasing}
          onClick={() => onChange({ ...settings, ambienceMode: 'erase' })}
        >
          Quitar casillas
        </button>
      </fieldset>
      <fieldset class="tool-group">
        <legend class="visually-hidden">Pincel</legend>
        <button
          type="button"
          class="tool"
          aria-pressed={settings.brush === 1}
          onClick={() => onChange({ ...settings, brush: 1 })}
        >
          Pincel de 1 casilla
        </button>
        <button
          type="button"
          class="tool"
          aria-pressed={settings.brush === 3}
          onClick={() => onChange({ ...settings, brush: 3 })}
        >
          Pincel de 3×3
        </button>
      </fieldset>
      <p class="tool-hint">
        El movimiento se ve aquí si tu dispositivo lo permite; si no, el plano queda fijo. Quitar
        casillas solo afecta al tipo elegido.
      </p>
    </>
  );
}
