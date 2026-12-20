// Generated from src/domain/mechanics/dayCost.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  DayCost,
  Diner,
  DinerCost,
  Fate,
  Intake,
  NeedState,
  NeedsRules,
  Surroundings,
  Taken,
} from './NeedsPolicy.ts';

const sum = (numbers: Iterable<number>): number => [...numbers].reduce((total, n) => total + n, 0);

/** The one among those who share a board with `hungry` that has most rations left, the first of them on a tie. */
function richest(
  hungry: Diner,
  diners: readonly Diner[],
  left: ReadonlyMap<string, number>,
): Diner | undefined {
  let best: Diner | undefined;
  for (const other of diners) {
    const has = left.get(other.id) as number;
    const shares = other.boards.some((board) => hungry.boards.includes(board));
    if (shares && has > 0 && (best === undefined || has > (left.get(best.id) as number))) {
      best = other;
    }
  }
  return best;
}

/**
 * Who eats from whose rations: each eats its own first, and whoever still needs more takes them one by one from
 * the richest of those who share a board with them. Each one's rations, by whose they were, own first.
 */
function shareRations(
  rules: NeedsRules,
  diners: readonly Diner[],
): ReadonlyMap<string, readonly Taken[]> {
  const left = new Map(diners.map(({ id, rations }) => [id, rations]));
  const taken = new Map(diners.map(({ id }) => [id, new Map<string, number>()]));
  const take = (diner: Diner, giverId: string, rations: number): void => {
    const mine = taken.get(diner.id) as Map<string, number>;
    mine.set(giverId, (mine.get(giverId) ?? 0) + rations);
    left.set(giverId, (left.get(giverId) as number) - rations);
  };
  for (const diner of diners) {
    take(diner, diner.id, Math.min(diner.rations, rules.portionsPerDay));
  }
  for (const diner of diners) {
    const eaten = sum((taken.get(diner.id) as Map<string, number>).values());
    for (let n = eaten; n < rules.portionsPerDay; n++) {
      const giver = richest(diner, diners, left);
      if (giver === undefined) break;
      take(diner, giver.id, 1);
    }
  }
  return new Map(
    [...taken].map(([id, byGiver]) => [
      id,
      [...byGiver]
        .filter(([, rations]) => rations > 0)
        .map(([fromId, rations]) => ({ fromId, rations })),
    ]),
  );
}

function fateOf(rules: NeedsRules, ifPassed: NeedState, ifFailed: NeedState): Fate {
  if (rules.isFatal(ifPassed)) return 'dies';
  return rules.isFatal(ifFailed) ? 'diesIfSaveFails' : 'survives';
}

/**
 * What a day costs a group under `rules`: what each one eats and drinks and from whose equipment, what the
 * group lacks, who has to save and what happens to each whether they pass or fail, so it can be told before
 * anything is done. Nothing here is rolled, written or taken from anybody.
 */
export function dayCostOf(
  rules: NeedsRules,
  diners: readonly Diner[],
  surroundings: Surroundings,
): DayCost {
  const rations = shareRations(rules, diners);
  const costs = diners.map((diner): DinerCost & { eaten: number } => {
    const taken = surroundings.foodHere ? [] : (rations.get(diner.id) as readonly Taken[]);
    const eaten = sum(taken.map((each) => each.rations));
    const waterskins = surroundings.waterNear
      ? 0
      : Math.min(diner.fullWaterskins, rules.waterskinsPerDay);
    const calculated: Intake = {
      food: surroundings.foodHere ? 'all' : rules.shareOf(eaten, rules.portionsPerDay),
      water: surroundings.waterNear ? 'all' : rules.shareOf(waterskins, rules.waterskinsPerDay),
    };
    const intake: Intake = { ...calculated, ...surroundings.corrections[diner.id] };
    const ifPassed = rules.afterDay(diner.state, intake, true);
    const ifFailed = rules.afterDay(diner.state, intake, false);
    return {
      id: diner.id,
      eaten,
      intake,
      taken,
      waterskins,
      save: rules.endOfDay(diner.state, intake),
      ifPassed,
      ifFailed,
      fate: fateOf(rules, ifPassed, ifFailed),
    };
  });
  return {
    diners: costs.map(({ eaten: _eaten, ...cost }) => cost),
    missing: {
      rations: surroundings.foodHere
        ? 0
        : sum(costs.map(({ eaten }) => rules.portionsPerDay - eaten)),
      waterskins: surroundings.waterNear
        ? 0
        : sum(costs.map(({ waterskins }) => rules.waterskinsPerDay - waterskins)),
    },
  };
}
