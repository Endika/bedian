import { useState } from 'preact/hooks';
import {
  type AreaPickRequest,
  type AreaPlace,
  needsAim,
} from '../../application/board/table/areaPicking';
import {
  type AreaForm,
  areaOf,
  BLANK_AREA,
  creaturesIn,
  reachFeet,
  reachMessage,
} from '../../application/combat/areaForm';
import {
  AREA_NOBODY,
  areaHiddenText,
  areaPlacedText,
  areaTickedText,
} from '../../application/combat/areaTexts';
import type { AreaMap, AreaShape } from '../../domain/board/areaCells';
import type { BoardToken } from '../../domain/board/BoardToken';
import type { DistanceUnit } from '../../domain/campaign/distanceUnit';

type Inputs = {
  unit: DistanceUnit;
  map: AreaMap;
  /** The creature that asks for the saving throw: a cone or a line starts where it stands. */
  caster: BoardToken;
  /** The creatures the saving throw may be asked of. */
  candidates: readonly BoardToken[];
  /** The first of those ticked, where a sphere or a cube is centred unless it was placed. */
  firstTicked: string | undefined;
  /** Ticks these, besides those that already are. */
  tick(ids: readonly string[]): void;
  /** Says what is wrong, in the form. */
  refuse(message: string): void;
  /** The name of the saving throw, for the bar that places the area. */
  label: string;
  /** Puts the area on the board and tells the form where it was put. */
  place(label: string, request: AreaPickRequest, done: (place: AreaPlace) => void): void;
};

/** The area of a saving throw as the form holds it: it keeps what was chosen while the area is being placed on the board. */
export function useAreaForm({
  unit,
  map,
  caster,
  candidates,
  firstTicked,
  tick,
  refuse,
  label,
  place,
}: Inputs) {
  const [form, setForm] = useState<AreaForm>(BLANK_AREA);
  const [note, setNote] = useState<string | null>(null);
  const drawn = areaOf(form, unit);
  const inArea = drawn.ok && drawn.value ? creaturesIn(drawn.value, map, candidates) : [];
  const hidden = inArea.filter((token) => token.hidden).map((token) => token.label);

  function placeOnBoard(shape: AreaShape) {
    const feet = reachFeet(form.reach, unit);
    if (feet === null) return refuse(reachMessage(unit));
    setNote(null);
    const standing = candidates.find(({ id }) => id === firstTicked) ?? caster;
    const { x, y } = needsAim(shape) ? caster : standing;
    const origin = form.center ?? { x, y };
    const at = needsAim(shape) ? (form.aim ?? origin) : origin;
    place(label, { shape, feet, origin, at }, ({ center, aim }) =>
      setForm((current) => ({ ...current, center, aim })),
    );
  }

  function tickInArea() {
    tick(inArea.map(({ id }) => id));
    setNote(inArea.length === 0 ? AREA_NOBODY : areaTickedText(inArea.length));
  }

  const shape = form.shape;
  return {
    drawn,
    reset: () => {
      setForm(BLANK_AREA);
      setNote(null);
    },
    fields: {
      form,
      placed:
        form.center === null || shape === ''
          ? null
          : areaPlacedText(shape, form.center, needsAim(shape) ? form.aim : null),
      note,
      hidden: hidden.length === 0 ? null : areaHiddenText(hidden),
      onShape: (next: AreaShape | '') => {
        setForm({ ...form, shape: next, center: null, aim: null });
        setNote(null);
      },
      onReach: (reach: string) => setForm({ ...form, reach }),
      onPlace: () => placeOnBoard(shape as AreaShape),
      onTick: tickInArea,
    },
  };
}
