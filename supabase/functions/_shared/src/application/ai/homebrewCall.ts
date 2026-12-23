// Generated from src/application/ai/homebrewCall.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { HomebrewEffect, HomebrewItem, HomebrewOrigin } from '../../domain/character/Homebrew.ts';
import type { HomebrewPolicy } from '../../domain/mechanics/HomebrewPolicy.ts';
import type { AbilityId, RuleProfile } from '../../domain/rules/RuleProfile.ts';
import {
  draftProblems,
  EMPTY_DRAFT,
  type HomebrewDraft,
  homebrewFrom,
} from '../character/sheet/homebrewDraft.ts';
import { catalogueOf } from '../character/wizard/catalogue.ts';
import type { ArgValue } from './toolSpec.ts';

type Args = Readonly<Record<string, ArgValue>>;

/** Who signs what the AI makes. */
const MADE_BY = 'El máster';

/** What the call says that the item does, in the order of its arguments. */
function effectsOf(args: Args): readonly HomebrewEffect[] {
  const effects: HomebrewEffect[] = [];
  if (args.attackBonus !== undefined) {
    effects.push({ kind: 'attack', bonus: args.attackBonus as number });
  }
  if (args.armorBonus !== undefined) {
    effects.push({ kind: 'armor-class', bonus: args.armorBonus as number });
  }
  if (args.damageDice !== undefined) {
    effects.push({
      kind: 'damage',
      dice: args.damageDice as string,
      damageTypeId: (args.damageType as string | undefined) ?? null,
      against:
        args.damageAgainst === undefined
          ? null
          : { kind: 'type', creatureTypeId: args.damageAgainst as string },
    });
  }
  if (args.healingDice !== undefined) {
    effects.push({ kind: 'healing', dice: args.healingDice as string });
  }
  if (args.resistance !== undefined) {
    effects.push({ kind: 'resistance', damageTypeId: args.resistance as string });
  }
  if (args.advantageSkill !== undefined) {
    effects.push({
      kind: 'advantage',
      on: { kind: 'skill', skillId: args.advantageSkill as string },
    });
  }
  if (args.advantageSave !== undefined) {
    effects.push({
      kind: 'advantage',
      on: { kind: 'save', abilityId: args.advantageSave as AbilityId },
    });
  }
  if (args.words !== undefined) effects.push({ kind: 'words', text: args.words as string });
  return effects;
}

const isSpell = (args: Args): boolean => args.madeFrom === 'spell';

/** The first argument that names something the profile does not have, or null. */
function unknownArg(args: Args, profile: RuleProfile): string | null {
  const known: Readonly<Record<string, readonly { readonly id: string }[]>> = {
    baseItemId: isSpell(args) ? profile.spells : catalogueOf(profile),
    damageType: profile.damageTypes,
    damageAgainst: profile.creatureTypes,
    resistance: profile.damageTypes,
    advantageSkill: profile.skills,
  };
  const wrong = Object.entries(known).find(
    ([name, things]) => args[name] !== undefined && !things.some(({ id }) => id === args[name]),
  );
  return wrong?.[0] ?? null;
}

export type HomebrewCallReading =
  | { readonly ok: true; readonly item: HomebrewItem }
  | {
      readonly ok: false;
      readonly code: 'unknown_id' | 'incomplete_item' | 'breaks_the_rules';
      readonly detail: string;
    };

/** The item a call of the game master asks to make, or why there is none: the AI never makes one beyond the rules. */
export function homebrewOfCall(
  args: Args,
  profile: RuleProfile,
  policy: HomebrewPolicy,
  level: number,
  made: { readonly id: string; readonly today: string; readonly origin: HomebrewOrigin },
): HomebrewCallReading {
  const unknown = unknownArg(args, profile);
  if (unknown !== null) {
    return {
      ok: false,
      code: 'unknown_id',
      detail: `"${unknown}" is no id of the rules: send the lowercase English name with hyphens, such as "${isSpell(args) ? 'fireball' : 'scimitar'}"`,
    };
  }
  const draft: HomebrewDraft & { readonly baseItemId: string } = {
    ...EMPTY_DRAFT,
    name: args.name as string,
    isSpell: isSpell(args),
    baseItemId: args.baseItemId as string,
    effects: effectsOf(args),
    cost: (args.inReturn as string | undefined) ?? '',
    uses: (args.uses as HomebrewDraft['uses'] | undefined) ?? 'always',
    charges: (args.charges as number | undefined) ?? 1,
    whenSpent: (args.whenSpent as HomebrewDraft['whenSpent'] | undefined) ?? 'plain',
    madeBy: MADE_BY,
    purpose: args.purpose as string,
  };
  if (draft.isSpell && args.uses !== undefined) {
    return {
      ok: false,
      code: 'incomplete_item',
      detail:
        'a spell is cast as the one it is made from: leave out "uses", "charges" and "whenSpent"',
    };
  }
  const problems = draftProblems(draft, profile);
  if (problems.length > 0) {
    return { ok: false, code: 'incomplete_item', detail: problems.join(' ') };
  }
  const item = homebrewFrom(draft, profile, policy, level, made);
  return item.offRules
    ? {
        ok: false,
        code: 'breaks_the_rules',
        detail: `it is too much for a character of level ${level}: ${draft.isSpell ? 'add less to it, or start from a spell of a lower level' : 'make it weaker, or give it fewer uses'}`,
      }
    : { ok: true, item };
}
