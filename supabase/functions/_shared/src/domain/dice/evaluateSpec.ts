// Generated from src/domain/dice/evaluateSpec.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { sum } from '../shared/lists.ts';
import type { Comparison, DiceGroup, DiceSpec, WeaponHit } from './DiceSpec.ts';
import type { HitVerdict, RolledDie, RollOutcome } from './RollOutcome.ts';

/**
 * The one place that turns faces into an outcome: keep rules, total, comparison and hit verdict.
 * `facesOf` gives the faces of each dice group, in the order the notation lists them; whoever
 * draws them (the server's generator, or a person reading physical dice) is the caller's business.
 */
export function evaluateSpec(
  spec: DiceSpec,
  facesOf: (group: DiceGroup, term: number) => readonly number[],
): RollOutcome {
  const dice: RolledDie[] = [];
  let total = 0;
  let hit: HitVerdict | null = null;
  spec.terms.forEach((term, index) => {
    if (term.kind === 'constant') {
      total += term.value;
      return;
    }
    const group = markKept(facesOf(term, index), term, index);
    dice.push(...group);
    total += term.sign * sum(group.filter((die) => !die.discarded).map((die) => die.value));
    if (term.hit) hit = hitVerdict(term.hit, (group[0] as RolledDie).value);
  });
  const success = spec.comparison === null ? null : compare(total, spec.comparison);
  return { dice, total, success, hit };
}

function markKept(values: readonly number[], group: DiceGroup, term: number): RolledDie[] {
  const kept = keptIndices(values, group);
  return values.map((value, position) => ({
    term,
    sides: group.sides,
    value,
    discarded: !kept.has(position),
  }));
}

function keptIndices(values: readonly number[], group: DiceGroup): ReadonlySet<number> {
  const positions = values.map((_, position) => position);
  if (group.keep === null) return new Set(positions);
  const direction = group.keep.mode === 'high' ? -1 : 1;
  // The sort is stable, so among equal values the earlier die is kept.
  positions.sort((a, b) => direction * ((values[a] as number) - (values[b] as number)));
  return new Set(positions.slice(0, group.keep.count));
}

function hitVerdict(hit: WeaponHit, face: number): HitVerdict {
  if (hit.faces.includes(face)) return 'hits';
  return face === hit.slowTargetFace ? 'hits-if-slow' : 'miss';
}

function compare(total: number, { operator, target }: Comparison): boolean {
  switch (operator) {
    case '>=':
      return total >= target;
    case '<=':
      return total <= target;
    case '>':
      return total > target;
    case '<':
      return total < target;
    case '=':
      return total === target;
  }
}
