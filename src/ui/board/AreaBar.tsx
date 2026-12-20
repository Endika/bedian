import {
  AREA_CHANGE_ORIGIN,
  AREA_CONFIRM,
  areaCoverText,
  areaStepText,
} from '../../application/combat/areaTexts';
import { CANCEL } from '../../application/combat/combatTexts';

type Props = {
  /** The name of the saving throw whose area is being placed. */
  label: string;
  stage: 'origin' | 'aim';
  /** Whether the area is a cone or a line, which run from an origin towards an aim. */
  aimed: boolean;
  /** How many cells the area would cover where the cursor is. */
  covered: number;
  onConfirm(): void;
  onChangeOrigin(): void;
  onCancel(): void;
};

/** What the game master does while placing an area: choose the cell of the cursor, go back to the origin of a cone or a line, or leave. */
export function AreaBar({
  label,
  stage,
  aimed,
  covered,
  onConfirm,
  onChangeOrigin,
  onCancel,
}: Props) {
  return (
    <fieldset class="table-placing-bar table-route-bar">
      <legend class="visually-hidden">{`Zona de «${label}»`}</legend>
      <output class="table-route-count">
        {areaStepText(stage, aimed)}
        {covered === 0 ? '' : `. ${areaCoverText(covered)}`}
      </output>
      <button type="button" class="button" onClick={onConfirm}>
        {AREA_CONFIRM}
      </button>
      {stage === 'aim' ? (
        <button type="button" class="button button-quiet" onClick={onChangeOrigin}>
          {AREA_CHANGE_ORIGIN}
        </button>
      ) : null}
      <button type="button" class="button button-quiet" onClick={onCancel}>
        {CANCEL}
      </button>
    </fieldset>
  );
}
