import { useEffect, useRef } from 'preact/hooks';
import type { AreaForm } from '../../../application/combat/areaForm';
import {
  AREA_FIELD,
  AREA_PLACE,
  AREA_REPLACE,
  AREA_SHAPE_LABELS,
  AREA_TICK,
  areaReachLabel,
  NO_AREA,
} from '../../../application/combat/areaTexts';
import type { AreaShape } from '../../../domain/board/areaCells';
import { AREA_SHAPES } from '../../../domain/board/areaCells';
import type { DistanceUnit } from '../../../domain/campaign/distanceUnit';

type Props = {
  unit: DistanceUnit;
  form: AreaForm;
  picking: boolean;
  /** Null while it was not placed. */
  placed: string | null;
  note: string | null;
  hidden: string | null;
  onShape(shape: AreaShape | ''): void;
  onReach(reach: string): void;
  onPlace(): void;
  onTick(): void;
};

export function AreaFields({
  unit,
  form,
  picking,
  placed,
  note,
  hidden,
  onShape,
  onReach,
  onPlace,
  onTick,
}: Props) {
  const place = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!picking) place.current?.focus();
  }, [picking]);

  return (
    <div class="token-menu-area">
      <label>
        {AREA_FIELD}
        <select
          class="control"
          value={form.shape}
          onChange={(event) => onShape(event.currentTarget.value as AreaShape | '')}
        >
          <option value="">{NO_AREA}</option>
          {AREA_SHAPES.map((shape) => (
            <option key={shape} value={shape}>
              {AREA_SHAPE_LABELS[shape]}
            </option>
          ))}
        </select>
      </label>
      {form.shape === '' ? null : (
        <>
          <label>
            {areaReachLabel(unit)}
            <input
              type="text"
              inputMode="decimal"
              autocomplete="off"
              class="control"
              value={form.reach}
              maxLength={5}
              onInput={(event) => onReach(event.currentTarget.value)}
            />
          </label>
          <button type="button" class="button button-quiet" ref={place} onClick={onPlace}>
            {placed === null ? AREA_PLACE : AREA_REPLACE}
          </button>
          {placed === null ? null : (
            <>
              <p class="token-menu-notice">{placed}</p>
              <button type="button" class="button button-quiet" onClick={onTick}>
                {AREA_TICK}
              </button>
            </>
          )}
          {hidden === null ? null : <p class="token-menu-notice">{hidden}</p>}
          {note === null ? null : (
            <p class="token-menu-notice" role="status">
              {note}
            </p>
          )}
        </>
      )}
    </div>
  );
}
