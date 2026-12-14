import { AMBIENT_LIGHT_LABELS } from '../../../application/board/editor/entities';
import { AMBIENT_LIGHTS, type AmbientLight } from '../../../domain/board/GridMap';

type Props = { value: AmbientLight; onChange(light: AmbientLight): void };

/** The ambient light of the map as a row of buttons, one pressed. */
export function AmbientLightPicker({ value, onChange }: Props) {
  return (
    <fieldset class="segmented ambient-light">
      <legend>Luz ambiental</legend>
      {AMBIENT_LIGHTS.map((light) => (
        <button
          key={light}
          type="button"
          aria-pressed={light === value}
          onClick={() => light !== value && onChange(light)}
        >
          {AMBIENT_LIGHT_LABELS[light].label}
          <span class="segmented-detail"> {AMBIENT_LIGHT_LABELS[light].detail}</span>
        </button>
      ))}
    </fieldset>
  );
}
