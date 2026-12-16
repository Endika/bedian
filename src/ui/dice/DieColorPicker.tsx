import { DEFAULT_DIE_COLOR, DIE_COLORS, dieColorOf } from '../../application/dice/dieColor';
import './dice.css';

type Props = {
  /** The stored id; null or one this version does not know is the default. */
  value: string | null;
  disabled?: boolean;
  /** The id chosen; null for the default die, which is what the profile stores for it. */
  onChange(id: string | null): void;
};

/** The colours a person may give their dice: every roll they make is drawn in it on every screen. */
export function DieColorPicker({ value, disabled = false, onChange }: Props) {
  const chosen = dieColorOf(value).id;
  return (
    <fieldset class="die-colors" disabled={disabled}>
      <legend class="visually-hidden">Color de tus dados</legend>
      {DIE_COLORS.map((color) => (
        <label key={color.id} class="die-color">
          <input
            type="radio"
            name="die-color"
            value={color.id}
            checked={chosen === color.id}
            onChange={() => onChange(color === DEFAULT_DIE_COLOR ? null : color.id)}
          />
          <span class="die-color-swatch" style={{ background: color.body }} aria-hidden="true" />
          {color.label}
        </label>
      ))}
    </fieldset>
  );
}
