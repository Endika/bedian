import { DiceSpecError } from '../../domain/dice/DiceSpecError';
import { dieSlots } from '../../domain/dice/outcomeFromFaces';
import { parseDiceSpec } from '../../domain/dice/parseDiceSpec';
import { faceOutOfRangeMessage, MISSING_FACE_MESSAGE } from './messages';

export type FaceSlot = {
  sides: number;
  label: string;
};

/** In the order the server expects the faces; null for a notation the server would refuse. */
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
  problems: (string | null)[];
  /** Only when there is no problem. */
  faces: number[] | null;
};

const WHOLE_NUMBER = /^[0-9]{1,4}$/;

export function checkFaces(slots: readonly FaceSlot[], typed: readonly string[]): FacesCheck {
  const faces = slots.map((_, index) => {
    const text = String(typed[index]).trim();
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
