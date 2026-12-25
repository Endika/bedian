// Generated from src/server/combat/featurePlan.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, isShownToPlayers } from '../../domain/board/BoardToken.ts';
import { RAGING } from '../../domain/board/tokenConditions.ts';
import { statusOf } from '../../domain/board/vitalStatus.ts';
import type {
  ClassFeature,
  ClassFeatureId,
  FeatureLeft,
} from '../../domain/character/ClassFeatures.ts';
import type { ActContext, ActError, PlanReply } from './actContext.ts';
import { type AttackResult, planAttack } from './attackPlan.ts';
import { effectLines } from './combatLog.ts';
import { leftOf, spentWhole } from './economy.ts';
import { healed } from './healing.ts';
import type { CombatantRow, CombatEvent, SheetChange, SpentChange, TokenChange } from './ports.ts';
import { clearLine, distanceFeet } from './reach.ts';

/** What using a feature gives in the turn; what a feature that is not here does is for the game master to tell. */
const GIVES: Partial<Record<ClassFeatureId, Omit<SpentChange, 'tokenId'>>> = {
  'action-surge': { surged: true },
  'bonus-dash': { dashes: 1 },
  'bonus-disengage': { disengaged: true },
  'patient-defense': { disengaged: true, dodging: true },
  'step-of-the-wind': { disengaged: true, dashes: 1 },
  'reckless-attack': { marks: ['reckless'] },
};

/** What a feature does besides spending: what changes, its lines, and how much of its counter it takes when that depends. */
type Done = {
  change?: TokenChange;
  sheet?: SheetChange | null;
  uses?: number;
  events: CombatEvent[];
};
type DoneReply = { ok: true; done: Done } | { ok: false; error: ActError };

/** What a feature that is for somebody is asked with. */
export type FeatureAim = { targetId?: string; amount?: number };

const TOUCH_FEET = 5;
const POISONED = 'poisoned';

/** The creature that is touched, itself unless another is named: beside it, alive and with hit points to count. */
function touched(
  { state, member, role }: ActContext,
  targetId: string,
): { ok: true; target: BoardToken } | { ok: false; error: ActError } {
  const { map, tokens } = state.board;
  const target = tokens.find(({ id }) => id === targetId);
  if (!target || (role === 'player' && !isShownToPlayers(target))) {
    return { ok: false, error: 'target_not_found' };
  }
  if (target.copyOf !== null || target.hpCurrent === null || statusOf(target) === 'dead') {
    return { ok: false, error: 'invalid_target' };
  }
  if (distanceFeet(map, member.token, target) > TOUCH_FEET) {
    return { ok: false, error: 'out_of_range' };
  }
  return clearLine(map, member.token, target)
    ? { ok: true, target }
    : { ok: false, error: 'no_line_of_sight' };
}

async function mend(ctx: ActContext, target: BoardToken, amount: number): Promise<Done> {
  const { change, sheet, gained } = healed(ctx.policy, target, amount);
  const effect = { what: 'heal', amount: gained } as const;
  return { change, sheet, events: await effectLines(ctx.actor, effect, target, null, ctx.nextId) };
}

const missing = ({ hpCurrent, hpMax }: BoardToken): number =>
  (hpMax as number) - (hpCurrent as number);

async function breathe(ctx: ActContext, spec: string): Promise<DoneReply> {
  const { token } = ctx.member;
  if (missing(token) <= 0) return { ok: false, error: 'at_full_health' };
  const rolled = await ctx.roll({
    spec,
    purpose: 'Tomar aliento',
    visibility: isShownToPlayers(token) ? 'public' : 'gm',
  });
  if (!rolled.ok) return rolled;
  return { ok: true, done: await mend(ctx, token, rolled.roll.total) };
}

async function layHands(ctx: ActContext, aim: FeatureAim, pool: number): Promise<DoneReply> {
  const found = touched(ctx, aim.targetId ?? ctx.member.token.id);
  if (!found.ok) return found;
  const lacks = missing(found.target);
  if (lacks <= 0) return { ok: false, error: 'at_full_health' };
  const points = Math.min(aim.amount ?? lacks, lacks, pool);
  return { ok: true, done: { ...(await mend(ctx, found.target, points)), uses: points } };
}

async function curePoison(ctx: ActContext, aim: FeatureAim): Promise<DoneReply> {
  const found = touched(ctx, aim.targetId ?? ctx.member.token.id);
  if (!found.ok) return found;
  const { id, conditions } = found.target;
  if (!conditions.includes(POISONED)) return { ok: false, error: 'not_poisoned' };
  const effect = { what: 'condition_off', conditionId: POISONED } as const;
  return {
    ok: true,
    done: {
      change: { id, conditions: conditions.filter((one) => one !== POISONED) },
      events: await effectLines(ctx.actor, effect, found.target, null, ctx.nextId),
    },
  };
}

async function rage(ctx: ActContext): Promise<DoneReply> {
  const { token } = ctx.member;
  if (token.conditions.includes(RAGING)) return { ok: false, error: 'already_active' };
  const effect = { what: 'condition_on', conditionId: RAGING } as const;
  return {
    ok: true,
    done: {
      change: { id: token.id, conditions: [...token.conditions, RAGING] },
      events: await effectLines(ctx.actor, effect, token, null, ctx.nextId),
    },
  };
}

/** The features that need no line of their own: what they do is one already. */
const SAYS_ITSELF: readonly ClassFeatureId[] = ['rage', 'bonus-strike', 'flurry-strike'];

/** What the features that do more than spend come to, each with what is left of its counter. */
const DOES: Partial<
  Record<ClassFeatureId, (ctx: ActContext, aim: FeatureAim, pool: number) => Promise<DoneReply>>
> = { rage, 'lay-on-hands': layHands, 'cure-poison': curePoison };

/** The sheets that change: the one of who is healed and the one of who spends, which may be the same. */
const sheetsOf = (
  characterId: string,
  healedSheet: SheetChange | null,
  use: SheetChange['use'] | null,
): SheetChange[] => {
  const spender = use ? { characterId, use } : null;
  if (healedSheet?.characterId === characterId) return [{ ...healedSheet, ...spender }];
  return [healedSheet, spender].filter((sheet) => sheet !== null);
};

type Own = ClassFeature & { spent: number };

/** How many strikes of a Flurry of Blows are still to be made: none before it is used. */
function flurryLeft({ strike }: Pick<ClassFeature, 'strike'>, { marks }: CombatantRow): number {
  const made = marks.filter((mark) => mark === 'flurry').length;
  return made === 0 || !strike ? 0 : Math.max(0, strike.times - made);
}

/** Whether the turn is at a point where the feature may be used, for the ones that depend on what has been done in it. */
function isDue(feature: Own, row: CombatantRow): boolean {
  if (feature.id === 'flurry-strike') return flurryLeft(feature, row) > 0;
  return (
    feature.id !== 'reckless-attack' ||
    (row.attacksMade === 0 && !row.surged && !row.marks.includes('reckless'))
  );
}

/** What is left of the features of a creature, without the ones that its turn does not let it use now. */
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

/** The strike that a feature makes, as any attack but paid for by the feature. */
async function strikeWith(
  ctx: ActContext,
  { id, economy, strike, counter }: Own,
  targetId: string,
  said: CombatEvent[],
): Promise<PlanReply<FeatureResult>> {
  const { token } = ctx.member;
  const planned = await planAttack(ctx, {
    targetId,
    source: { weaponId: (strike as { weaponId: string }).weaponId },
    economy,
  });
  if (!planned.ok) return planned;
  const { plan } = planned;
  const flurry: Pick<SpentChange, 'marks'> = id === 'bonus-strike' ? {} : { marks: ['flurry'] };
  return {
    ok: true,
    plan: {
      ...plan,
      sheets: [
        ...plan.sheets,
        ...(counter
          ? [
              {
                characterId: token.characterId as string,
                use: { counterId: counter.id, max: counter.max },
              },
            ]
          : []),
      ],
      spent: plan.spent.map((spent) => ({ ...spent, ...flurry })),
      events: [...said, ...plan.events],
      result: { attack: plan.result },
    },
  };
}

/** What whoever uses a feature is told: the attack, when it makes one. */
export type FeatureResult = { attack?: AttackResult };

/**
 * A feature of the class of a character: it takes the action or the bonus action, spends one of its counter if it has
 * one, and does what the rules of the table can do of it. Action Surge takes neither, but gives the action of the turn
 * back once it is spent, once a turn at most; a Reckless Attack is chosen before the first attack of the turn.
 */
export async function planFeature(
  ctx: ActContext,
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
  const { counter, economy, healing, cost = 1 } = feature;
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
    return aim.targetId === undefined
      ? { ok: false, error: 'target_not_found' }
      : strikeWith(ctx, feature, aim.targetId, said);
  }
  const doing =
    healing === undefined ? await DOES[featureId]?.(ctx, aim, pool) : await breathe(ctx, healing);
  if (doing?.ok === false) return doing;
  const { change, sheet, uses = cost, events } = doing?.done ?? { events: [] };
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
