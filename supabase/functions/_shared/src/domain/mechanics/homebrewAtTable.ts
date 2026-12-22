// Generated from src/domain/mechanics/homebrewAtTable.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../character/Character.ts';
import type { HomebrewItem } from '../character/Homebrew.ts';
import type { RuleProfile } from '../rules/RuleProfile.ts';
import type { HomebrewPolicy } from './HomebrewPolicy.ts';

export type HomebrewVerdict = 'accepted' | 'plain';

/** What the game master of a table decided about an item of a character, as it was then. */
export interface HomebrewRuling {
  readonly itemId: string;
  readonly content: string;
  readonly verdict: HomebrewVerdict;
}

/** What a table needs to say which items count at it. */
export interface HomebrewTable {
  readonly campaignId: string;
  /** Whether a person runs it: with the AI nobody can accept what the rules do not. */
  readonly humanGm: boolean;
  readonly rulings: readonly HomebrewRuling[];
}

/** How an item stands at a table: it counts, or it acts as the plain item it is made from, for good or until it is decided. */
export type HomebrewStanding = 'counts' | 'plain' | 'waiting';

/** The text of what an item is and does, whatever is left of its uses: a decision is about this and no longer holds when it changes. */
export function homebrewContent({
  name,
  baseItemId,
  baseKind,
  effects,
  cost,
  uses,
}: HomebrewItem): string {
  const limits = uses.kind === 'charges' ? [uses.maximum, uses.whenSpent] : [];
  const kind = baseKind === undefined ? [] : [baseKind];
  return JSON.stringify([name, baseItemId, effects, cost, uses.kind, ...limits, ...kind]);
}

function isFromElsewhere({ origin }: HomebrewItem, campaignId: string): boolean {
  switch (origin.kind) {
    case 'campaign':
      return origin.campaignId !== campaignId;
    default:
      return true;
  }
}

export function homebrewStanding(
  item: HomebrewItem,
  level: number,
  { campaignId, humanGm, rulings }: HomebrewTable,
  policy: HomebrewPolicy,
  profile: Pick<RuleProfile, 'spells'>,
): HomebrewStanding {
  const { total, allowance } = policy.measure(item, level, profile);
  const fits = total <= allowance;
  if (!humanGm) return fits ? 'counts' : 'plain';
  const content = homebrewContent(item);
  const ruling = rulings.find((one) => one.itemId === item.id && one.content === content);
  if (ruling !== undefined) return ruling.verdict === 'accepted' ? 'counts' : 'plain';
  return fits && isFromElsewhere(item, campaignId) ? 'counts' : 'waiting';
}

/** The character as it plays at a table: what does not count there does nothing special. */
export function characterAtTable(
  character: Character,
  table: HomebrewTable,
  policy: HomebrewPolicy,
  profile: Pick<RuleProfile, 'spells'>,
): Character {
  if (character.homebrew === undefined) return character;
  const level = character.classes.reduce((sum, one) => sum + one.level, 0);
  return {
    ...character,
    homebrew: character.homebrew.map((item) =>
      homebrewStanding(item, level, table, policy, profile) === 'counts'
        ? item
        : { ...item, effects: [] },
    ),
  };
}
