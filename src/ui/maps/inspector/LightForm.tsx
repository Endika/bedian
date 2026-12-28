import { updateLight } from '../../../application/board/editor/commands/lights';
import {
  EDITOR_DISTANCE_UNIT,
  FLICKER_LABELS,
  LIGHT_PRESETS,
  lightPresetText,
} from '../../../application/board/editor/entities';
import { type FlickerKind, MAX_LIGHT_FEET } from '../../../domain/board/GridMap';
import { lightCell } from '../../../domain/board/lights';
import { distanceStep, distanceUnitName } from '../../../domain/campaign/distanceUnit';
import { CheckField, distances, Notice, NumberField, placeText, SelectField } from './fields';
import { differs, type FormProps, type Refusal, useEdits } from './useEdits';

export function LightForm(props: FormProps) {
  const { map, id } = props;
  const { notice, put } = useEdits(props, 'Así la luz no alumbraría: deja al menos un radio.');
  const light = map.lights.find((l) => l.id === id);
  if (!light) return null;
  const at = lightCell(map, light);
  const apply = (patch: Parameters<typeof updateLight>[2]): Refusal =>
    put(updateLight(map, id, patch), differs(light, patch));
  return (
    <>
      <fieldset class="tool-group">
        <legend>Valores de la regla</legend>
        {LIGHT_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            class="tool"
            onClick={() =>
              apply({
                brightFeet: preset.brightFeet,
                dimFeet: preset.dimFeet,
                color: preset.color,
                flicker: preset.flicker,
              })
            }
          >
            {lightPresetText(preset, EDITOR_DISTANCE_UNIT)}
          </button>
        ))}
      </fieldset>
      <NumberField
        label={`Luz brillante (${distanceUnitName(EDITOR_DISTANCE_UNIT)})`}
        value={light.brightFeet}
        min={0}
        max={MAX_LIGHT_FEET}
        step={distanceStep(EDITOR_DISTANCE_UNIT)}
        codec={distances(EDITOR_DISTANCE_UNIT)}
        onCommit={(brightFeet) => apply({ brightFeet: brightFeet as number })}
      />
      <NumberField
        label={`Luz tenue (${distanceUnitName(EDITOR_DISTANCE_UNIT)})`}
        value={light.dimFeet}
        min={0}
        max={MAX_LIGHT_FEET}
        step={distanceStep(EDITOR_DISTANCE_UNIT)}
        codec={distances(EDITOR_DISTANCE_UNIT)}
        onCommit={(dimFeet) => apply({ dimFeet: dimFeet as number })}
      />
      <label class="field-inline">
        Color
        <input
          type="color"
          value={light.color}
          onChange={(event) => apply({ color: event.currentTarget.value })}
        />
      </label>
      <SelectField<FlickerKind>
        label="Parpadeo"
        value={light.flicker}
        options={(Object.keys(FLICKER_LABELS) as FlickerKind[]).map((flicker) => ({
          value: flicker,
          label: FLICKER_LABELS[flicker],
        }))}
        onCommit={(flicker) => apply({ flicker })}
      />
      <CheckField
        label="Ocultar el dibujo de la luz"
        checked={light.hidden === true}
        onCommit={(hidden) => apply({ hidden })}
      />
      <p class="tool-hint">
        Oculto, el grupo ve la claridad y no la vela o la antorcha. Tú la ves translúcida.
      </p>
      <Notice text={notice} />
      <p class="tool-hint">
        {placeText(at.x, at.y)}
        {light.tokenId === null ? '' : ', con su ficha'}. Una luz sin radio no alumbra: pon al menos
        uno.
      </p>
    </>
  );
}
