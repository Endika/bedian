import {
  AREA_CHANGE_ORIGIN,
  AREA_CONFIRM,
  areaCoverText,
  areaStepText,
} from '../../application/combat/areaTexts';
import { CANCEL } from '../../application/combat/combatTexts';

type Props = {
  label: string;
  stage: 'origin' | 'aim';
  /** Cone or line: aimed from an origin. */
  aimed: boolean;
  /** Cells covered where the cursor is. */
  covered: number;
  onConfirm(): void;
  onChangeOrigin(): void;
  onCancel(): void;
};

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
