import { DiceSpecError } from '../../domain/dice/DiceSpecError';
import { dieSlots } from '../../domain/dice/outcomeFromFaces';
import { parseDiceSpec } from '../../domain/dice/parseDiceSpec';
import { faceOutOfRangeMessage, MISSING_FACE_MESSAGE } from './messages';

export type FaceSlot = {
  sides: number;
  /** For a person and a screen reader, such as «d6 n.º 2»: dice of the same kind are numbered together. */
  label: string;
};

/**
 * The dice the person has to read for a notation, in the order the server expects their faces, or
 * null if the notation is not one. Anything the server would refuse as a notation is refused here too.
 */
export function faceSlots(notation: string): FaceSlot[] | null {
  try {
    const seen = new Map<number, number>();
    return dieSlots(parseDiceSpec(notation.trim())).map(({ sides }) => {
      const n = (seen.get(sides) ?? 0) + 1;
      seen.set(sides, n);
      return { sides, label: `d${sides} n.º ${n}` };
    });
  } catch (error) {
    if (error instanceof DiceSpecError) return null;
    throw error;
  }
}

export type FacesCheck = {
  /** One entry per die: what is wrong with what was typed, or null. */
  problems: (string | null)[];
  /** Every face, only when none of them has a problem. */
  faces: number[] | null;
};

const WHOLE_NUMBER = /^[0-9]{1,4}$/;

/** Reads what was typed for each die; a face is a whole number from 1 to the sides of its die. */
export function checkFaces(slots: readonly FaceSlot[], typed: readonly string[]): FacesCheck {
  const faces = slots.map((_, index) => {
    const text = (typed[index] ?? '').trim();
    return WHOLE_NUMBER.test(text) ? Number(text) : null;
  });
  const problems = slots.map(({ sides }, index) => {
    const face = faces[index] as number | null;
    if (face === null) return MISSING_FACE_MESSAGE;
    return face >= 1 && face <= sides ? null : faceOutOfRangeMessage(sides);
  });
  return {
    problems,
    faces: problems.every((problem) => problem === null) ? (faces as number[]) : null,
  };
}
