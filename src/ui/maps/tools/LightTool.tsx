import {
  EDITOR_DISTANCE_UNIT,
  LIGHT_PRESETS,
  lightPresetText,
} from '../../../application/board/editor/entities';
import type { ToolSettings } from '../../../application/board/editor/tools';
import { distanceUnitName } from '../../../domain/campaign/distanceUnit';

type Props = { settings: ToolSettings; onChange(settings: ToolSettings): void };

export function LightTool({ settings, onChange }: Props) {
  return (
    <>
      <fieldset class="tool-group">
        <legend class="visually-hidden">Tipo de luz</legend>
        {LIGHT_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            class="tool"
            aria-pressed={settings.presetId === preset.id}
            onClick={() => onChange({ ...settings, presetId: preset.id })}
          >
            {lightPresetText(preset, EDITOR_DISTANCE_UNIT)}
          </button>
        ))}
      </fieldset>
      <p class="tool-hint">
        Toca una casilla para poner la luz; luego ajusta radios, color y parpadeo en el panel.
        Brillante y tenue, en {distanceUnitName(EDITOR_DISTANCE_UNIT)}.
      </p>
    </>
  );
}
