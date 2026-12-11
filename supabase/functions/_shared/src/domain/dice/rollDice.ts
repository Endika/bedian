// Generated from src/domain/dice/rollDice.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { sum } from '../shared/lists.ts';
import type { Rng } from '../shared/Rng.ts';
import type { Comparison, DiceGroup, DiceSpec, WeaponHit } from './DiceSpec.ts';
import type { HitVerdict, RolledDie, RollOutcome } from './RollOutcome.ts';

/** Rolls every die of the spec with the given generator; the same generator state gives the same outcome. */
export function rollDice(spec: DiceSpec, rng: Rng): RollOutcome {
  const dice: RolledDie[] = [];
  let total = 0;
  let hit: HitVerdict | null = null;
  spec.terms.forEach((term, index) => {
    if (term.kind === 'constant') {
      total += term.value;
      return;
    }
    const group = rollGroup(term, index, rng);
    dice.push(...group);
    total += term.sign * sum(group.filter((die) => !die.discarded).map((die) => die.value));
    if (term.hit) hit = hitVerdict(term.hit, (group[0] as RolledDie).value);
  });
  const success = spec.comparison === null ? null : compare(total, spec.comparison);
  return { dice, total, success, hit };
}

function rollGroup(group: DiceGroup, term: number, rng: Rng): RolledDie[] {
  const rolled = Array.from({ length: group.count }, () => rng.nextInt(1, group.sides));
  const kept = keptIndices(rolled, group);
  return rolled.map((value, position) => ({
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
