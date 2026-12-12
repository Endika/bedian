// Generated from src/domain/dice/outcomeFromFaces.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { DiceGroup, DiceSpec } from './DiceSpec.ts';
import { evaluateSpec } from './evaluateSpec.ts';
import type { RollOutcome } from './RollOutcome.ts';

/** One die the person has to read: the faces are asked for in the order of the notation. */
export type DieSlot = { term: number; sides: number };

export type FacesProblem = 'wrong_count' | 'face_out_of_range';

export type FacesResult = { ok: true; outcome: RollOutcome } | { ok: false; problem: FacesProblem };

const groupsOf = (spec: DiceSpec): { group: DiceGroup; term: number }[] =>
  // A constant has no count, so letting it through would still add no die.
  // Stryker disable next-line ConditionalExpression: equivalent, see above
  spec.terms.flatMap((group, term) => (group.kind === 'dice' ? [{ group, term }] : []));

/** The dice a notation needs, one slot for every die, in the order of the notation. */
export function dieSlots(spec: DiceSpec): DieSlot[] {
  return groupsOf(spec).flatMap(({ group, term }) =>
    Array.from({ length: group.count }, () => ({ term, sides: group.sides })),
  );
}

const isFace = (value: number, sides: number): boolean =>
  Number.isInteger(value) && value >= 1 && value <= sides;

/**
 * The outcome of dice that were read off real dice: the same keep rules, total, comparison and hit
 * verdict as a server roll, from the faces given. The count has to match the notation exactly and
 * every face has to exist on its die; nothing else is trusted.
 */
export function outcomeFromFaces(spec: DiceSpec, faces: readonly number[]): FacesResult {
  const slots = dieSlots(spec);
  if (faces.length !== slots.length) return { ok: false, problem: 'wrong_count' };
  if (slots.some(({ sides }, position) => !isFace(faces[position] as number, sides))) {
    return { ok: false, problem: 'face_out_of_range' };
  }
  let next = 0;
  const outcome = evaluateSpec(spec, ({ count }) => {
    const taken = faces.slice(next, next + count);
    next += count;
    return taken;
  });
  return { ok: true, outcome };
}
