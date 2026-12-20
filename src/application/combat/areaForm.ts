import {
  type AreaMap,
  type AreaShape,
  type AreaTemplate,
  areaCells,
  cellCode,
  MAX_AREA_FEET,
} from '../../domain/board/areaCells';
import type { BoardToken } from '../../domain/board/BoardToken';
import type { Cell } from '../../domain/board/edges';
import {
  type DistanceUnit,
  distanceRangeMessage,
  parseDistance,
} from '../../domain/campaign/distanceUnit';
import { needsAim } from '../board/table/areaPicking';
import { NO_AREA_PLACED } from './areaTexts';
import type { Checked } from './gmActs';

/** The smallest reach of an area: a cell of the rules. */
export const MIN_AREA_FEET = 5;

/** What the saving throw says of its area, as typed and chosen: no shape is no area. */
export type AreaForm = {
  shape: AreaShape | '';
  reach: string;
  center: Cell | null;
  aim: Cell | null;
};

export const BLANK_AREA: AreaForm = { shape: '', reach: '', center: null, aim: null };

/** The reach typed, in feet, or null when it is not one the server takes. */
export function reachFeet(reach: string, unit: DistanceUnit): number | null {
  const feet = parseDistance(reach.trim(), unit) ?? 0;
  return feet >= MIN_AREA_FEET && feet <= MAX_AREA_FEET ? feet : null;
}

/** What to say when the reach is not one, with the range that is allowed. */
export const reachMessage = (unit: DistanceUnit): string =>
  distanceRangeMessage(MIN_AREA_FEET, MAX_AREA_FEET, unit);

/** The area the form makes, null for none, or what is wrong with it, in Spanish. */
export function areaOf(form: AreaForm, unit: DistanceUnit): Checked<AreaTemplate | null> {
  if (form.shape === '') return { ok: true, value: null };
  const feet = reachFeet(form.reach, unit);
  if (feet === null) {
    return { ok: false, message: reachMessage(unit) };
  }
  const { center, aim } = form;
  const unplaced = { ok: false, message: NO_AREA_PLACED } as const;
  if (center === null) return unplaced;
  const template: AreaTemplate = { shape: form.shape, x: center.x, y: center.y, feet };
  if (!needsAim(form.shape)) return { ok: true, value: template };
  return aim === null ? unplaced : { ok: true, value: { ...template, aim } };
}

/** The tokens, of those given, that stand on a cell of the area, whole or in part. */
export function creaturesIn(
  template: AreaTemplate,
  map: AreaMap,
  tokens: readonly BoardToken[],
): BoardToken[] {
  const covered = new Set(areaCells(template, map));
  return tokens.filter(({ x, y, size }) =>
    Array.from({ length: size * size }, (_, index) =>
      cellCode({ x: x + (index % size), y: y + Math.floor(index / size) }),
    ).some((code) => covered.has(code)),
  );
}
