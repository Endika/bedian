// Generated from src/server/combat/featurePlan.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, isShownToPlayers } from '../../domain/board/BoardToken.ts';
import { distanceFeet } from '../../domain/board/distance.ts';
import { INNATE_SORCERY, RAGING } from '../../domain/board/tokenConditions.ts';
import type {
  ClassFeature,
  ClassFeatureId,
  FeatureLeft,
  HealingFeatureId,
} from '../../domain/character/ClassFeatures.ts';
import type { ActContext, ActError, PlanReply } from './actContext.ts';
import { addToBlow, hasBareBlow } from './addedBlow.ts';
import { planAttack } from './attackPlan.ts';
import { breatheOut } from './breath.ts';
import { effectLines } from './combatLog.ts';
import { leftOf, spentWhole } from './economy.ts';
import { type FeatureResult, type Own, sheetsOf, useOf } from './featureUse.ts';
import {
  type FeatureDone,
  healWith,
  isHealingFeature,
  isTouchable,
  touchesNobody,
} from './healingFeature.ts';
import type { CombatantRow, CombatEvent, SpentChange, TurnMark } from './ports.ts';
import { clearLine } from './reach.ts';
import type { SaveContext } from './savePlan.ts';

/** Features not listed are for the game master to tell. */
const GIVES: Partial<Record<ClassFeatureId, Omit<SpentChange, 'tokenId'>>> = {
  'action-surge': { surged: true },
  'bonus-dash': { dashes: 1 },
  'bonus-disengage': { disengaged: true },
  'patient-defense': { disengaged: true, dodging: true },
  'step-of-the-wind': { disengaged: true, dashes: 1 },
  'reckless-attack': { marks: ['reckless'] },
  'adrenaline-rush': { dashes: 1 },
};

type DoneReply = { ok: true; done: FeatureDone } | { ok: false; error: ActError };

export type FeatureAim = { targetId?: string; amount?: number };

const TOUCH_FEET = 5;

/** Itself unless another is named: beside it, alive and with hit points. */
function touched(
  { state, member, role }: ActContext,
  targetId: string,
): { ok: true; target: BoardToken } | { ok: false; error: ActError } {
  const { map, tokens } = state.board;
  const target = tokens.find(({ id }) => id === targetId);
  if (!target || (role === 'player' && !isShownToPlayers(target))) {
    return { ok: false, error: 'target_not_found' };
  }
  if (!isTouchable(target)) return { ok: false, error: 'invalid_target' };
  if (distanceFeet(map, member.token, target) > TOUCH_FEET) {
    return { ok: false, error: 'out_of_range' };
  }
  return clearLine(map, member.token, target)
    ? { ok: true, target }
    : { ok: false, error: 'no_line_of_sight' };
}

async function mendWith(
  ctx: ActContext,
  feature: Own & { id: HealingFeatureId },
  { targetId, amount }: FeatureAim,
  pool: number,
): Promise<DoneReply> {
  const { token } = ctx.member;
  const found = touchesNobody(feature.id)
    ? ({ ok: true, target: token } as const)
    : touched(ctx, targetId ?? token.id);
  return found.ok ? healWith(ctx, feature, found.target, { amount, pool }) : found;
}

const unleash =
  (conditionId: string) =>
  async (ctx: ActContext): Promise<DoneReply> => {
    const { token } = ctx.member;
    if (token.conditions.includes(conditionId)) return { ok: false, error: 'already_active' };
    const effect = { what: 'condition_on', conditionId } as const;
    return {
      ok: true,
      done: {
        change: { id: token.id, conditions: [...token.conditions, conditionId] },
        events: await effectLines(ctx.actor, effect, token, null, ctx.nextId),
      },
    };
  };

/** What they do is already a line. */
const SAYS_ITSELF: readonly ClassFeatureId[] = [
  'rage',
  'innate-sorcery',
  'bonus-strike',
  'flurry-strike',
];

const DOES: Partial<Record<ClassFeatureId, (ctx: ActContext) => Promise<DoneReply>>> = {
  rage: unleash(RAGING),
  'innate-sorcery': unleash(INNATE_SORCERY),
};

/** None before Flurry of Blows is used. */
function flurryLeft({ strike }: Pick<ClassFeature, 'strike'>, { marks }: CombatantRow): number {
  const made = marks.filter((mark) => mark === 'flurry').length;
  return made === 0 || !strike ? 0 : Math.max(0, strike.times - made);
}

function isDue(feature: Own, row: CombatantRow): boolean {
  if (feature.id === 'flurry-strike') return flurryLeft(feature, row) > 0;
  if (feature.blow) return hasBareBlow(row);
  return (
    feature.id !== 'reckless-attack' ||
    (row.attacksMade === 0 && !row.surged && !row.marks.includes('reckless'))
  );
}

/** Without those the turn does not allow now. */
export const featuresLeft = (features: readonly Own[], row: CombatantRow): FeatureLeft[] =>
  features
    .filter((feature) => isDue(feature, row))
    .map((feature) => {
      const { id, economy, counter, cost = 1, spent, strike } = feature;
      const uses = counter && {
        left: Math.max(0, Math.floor((counter.max - spent) / cost)),
        max: Math.floor(counter.max / cost),
      };
      const blows = id === 'flurry-strike' && strike;
      return {
        id,
        economy,
        uses: blows ? { left: flurryLeft(feature, row), max: blows.times } : uses,
      };
    });

/** Paid by the feature. */
async function strikeWith(
  ctx: ActContext,
  feature: Own,
  targetId: string,
  said: CombatEvent[],
): Promise<PlanReply<FeatureResult>> {
  const { id, economy, strike } = feature;
  const { token } = ctx.member;
  const planned = await planAttack(ctx, {
    targetId,
    source: { weaponId: (strike as { weaponId: string }).weaponId },
    economy,
  });
  if (!planned.ok) return planned;
  const { plan } = planned;
  const flurry: TurnMark[] = id === 'bonus-strike' ? [] : ['flurry'];
  return {
    ok: true,
    plan: {
      ...plan,
      sheets: [...plan.sheets, ...sheetsOf(token.characterId as string, null, useOf(feature))],
      spent: plan.spent.map((spent) => ({
        ...spent,
        marks: [...(spent.marks as readonly TurnMark[]), ...flurry],
      })),
      events: [...said, ...plan.events],
      result: { attack: plan.result },
    },
  };
}

/** Action Surge takes neither action nor bonus action. */
export async function planFeature(
  ctx: SaveContext,
  featureId: ClassFeatureId,
  aim: FeatureAim,
): Promise<PlanReply<FeatureResult>> {
  const { member, policy, actor } = ctx;
  const { token, row } = member;
  const { characterId } = token;
  const fighter = (await ctx.fighters.of(ctx.state.board, [token])).get(token.id);
  if (!fighter || characterId === null) return { ok: false, error: 'unknown_feature' };
  const feature = fighter.features?.find(({ id }) => id === featureId);
  if (!feature) return { ok: false, error: 'unknown_feature' };
  const { id, counter, economy, cost = 1 } = feature;
  const pool = counter === null ? 0 : counter.max - feature.spent;
  if (counter !== null && pool < cost) return { ok: false, error: 'no_uses_left' };

  const allowance = policy.allowance(
    { speedFeet: token.speedFeet, attacksPerAction: fighter.attacksPerAction },
    { conditions: token.conditions, exhaustion: token.exhaustion, dodging: row.dodging },
  );
  const asked =
    featureId === 'action-surge' || featureId === 'reckless-attack' ? 'action' : economy;
  const left = leftOf(asked, row, allowance);
  if (!isDue(feature, row)) return { ok: false, error: 'nothing_left' };
  if (featureId === 'action-surge') {
    if (left === 'cannot_act') return { ok: false, error: left };
    if (row.surged) return { ok: false, error: 'nothing_left' };
    if (left === 'ok') return { ok: false, error: 'action_left' };
  } else if (left !== 'ok') return { ok: false, error: left };

  const says = { what: 'action', actionId: featureId } as const;
  const said = SAYS_ITSELF.includes(featureId)
    ? []
    : await effectLines(actor, says, token, null, ctx.nextId);
  if (feature.strike) {
    // Without a target the attack finds nobody, and says so.
    return strikeWith(ctx, feature, aim.targetId as string, said);
  }
  if (feature.breath) return breatheOut(ctx, feature, feature.breath, aim.targetId, said);
  if (feature.blow) return addToBlow(ctx, feature, feature.blow, said);
  const { temporaryHitPoints = 0 } = feature;
  const doing = isHealingFeature(id)
    ? await mendWith(ctx, { ...feature, id }, aim, pool)
    : await DOES[featureId]?.(ctx);
  if (doing?.ok === false) return doing;
  const {
    change,
    sheet,
    uses = cost,
    events,
  } = doing?.done ?? {
    events: [],
    sheet:
      temporaryHitPoints > (fighter.temporaryHitPoints ?? 0)
        ? { characterId, temporary: temporaryHitPoints }
        : null,
  };
  const use = counter && { counterId: counter.id, max: counter.max, ...(uses > 1 && { uses }) };
  return {
    ok: true,
    plan: {
      tokens: change ? [change] : [],
      sheets: sheetsOf(characterId, sheet ?? null, use),
      spent: [
        {
          ...(economy === 'none' ? { tokenId: token.id } : spentWhole(economy, token.id)),
          ...GIVES[featureId],
        },
      ],
      events: [...said, ...events],
      result: {},
    },
  };
}
