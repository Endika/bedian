// Generated from src/server/combat/featurePlan.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isShownToPlayers } from '../../domain/board/BoardToken.ts';
import { RAGING } from '../../domain/board/tokenConditions.ts';
import type { ClassFeatureId } from '../../domain/character/ClassFeatures.ts';
import type { ActContext, ActError, Plan, PlanReply } from './actContext.ts';
import { effectLines } from './combatLog.ts';
import { leftOf, spentWhole } from './economy.ts';
import type { CombatantRow, SpentChange, TokenChange } from './ports.ts';
import { vitalOf } from './standing.ts';

/** What using a feature gives in the turn; what a feature that is not here does is for the game master to tell. */
const GIVES: Partial<Record<ClassFeatureId, Omit<SpentChange, 'tokenId'>>> = {
  'action-surge': { surged: true },
  'bonus-dash': { dashes: 1 },
  'bonus-disengage': { disengaged: true },
  'patient-defense': { disengaged: true, dodging: true },
  'step-of-the-wind': { disengaged: true, dashes: 1 },
  'reckless-attack': { marks: ['reckless'] },
};

/** What a feature does besides spending: the change of the token, the hit points it is left with and its lines. */
type Done = Pick<Plan<object>, 'events'> & { change?: TokenChange; sheet?: { current: number } };
type DoneReply = { ok: true; done: Done } | { ok: false; error: ActError };

async function heal(ctx: ActContext, spec: string): Promise<DoneReply> {
  const { token } = ctx.member;
  const max = token.hpMax as number;
  const before = vitalOf(token);
  if (before.hitPoints >= max) return { ok: false, error: 'at_full_health' };
  const rolled = await ctx.roll({
    spec,
    purpose: 'Tomar aliento',
    visibility: isShownToPlayers(token) ? 'public' : 'gm',
  });
  if (!rolled.ok) return rolled;
  const { hitPoints } = ctx.policy.onHeal(before, rolled.roll.total, max);
  const effect = { what: 'heal', amount: hitPoints - before.hitPoints } as const;
  return {
    ok: true,
    done: {
      change: { id: token.id, hpCurrent: hitPoints },
      sheet: { current: hitPoints },
      events: await effectLines(ctx.actor, effect, token, null, ctx.nextId),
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

/** Whether a creature may still choose to attack recklessly: before the first attack of its turn, and once. */
export const mayGoReckless = ({ attacksMade, surged, marks }: CombatantRow): boolean =>
  attacksMade === 0 && !surged && !marks.includes('reckless');

/**
 * A feature of the class of a character: it takes the action or the bonus action, spends one of its counter if it has
 * one, and does what the rules of the table can do of it. Action Surge takes neither, but gives the action of the turn
 * back once it is spent, once a turn at most; a Reckless Attack is chosen before the first attack of the turn.
 */
export async function planFeature(
  ctx: ActContext,
  featureId: ClassFeatureId,
): Promise<PlanReply<object>> {
  const { member, policy, actor } = ctx;
  const { token, row } = member;
  const { characterId } = token;
  const fighter = (await ctx.fighters.of(ctx.state.board, [token])).get(token.id);
  if (!fighter || characterId === null) return { ok: false, error: 'unknown_feature' };
  const feature = fighter.features?.find(({ id }) => id === featureId);
  if (!feature) return { ok: false, error: 'unknown_feature' };
  const { counter, economy, healing } = feature;
  if (counter !== null && feature.spent >= counter.max) return { ok: false, error: 'no_uses_left' };

  const allowance = policy.allowance(
    { speedFeet: token.speedFeet, attacksPerAction: fighter.attacksPerAction },
    { conditions: token.conditions, exhaustion: token.exhaustion, dodging: row.dodging },
  );
  const left = leftOf(economy === 'none' ? 'action' : economy, row, allowance);
  if (featureId === 'reckless-attack') {
    if (left !== 'ok') return { ok: false, error: left };
    if (!mayGoReckless(row)) return { ok: false, error: 'nothing_left' };
  } else if (economy === 'none') {
    if (left === 'cannot_act') return { ok: false, error: left };
    if (row.surged) return { ok: false, error: 'nothing_left' };
    if (left === 'ok') return { ok: false, error: 'action_left' };
  } else if (left !== 'ok') return { ok: false, error: left };

  const says = { what: 'action', actionId: featureId } as const;
  const said = featureId === 'rage' ? [] : await effectLines(actor, says, token, null, ctx.nextId);
  let done: Done = { events: [] };
  if (healing !== undefined || featureId === 'rage') {
    const reply = await (healing === undefined ? rage(ctx) : heal(ctx, healing));
    if (!reply.ok) return reply;
    done = reply.done;
  }
  const use = counter === null ? {} : { use: { counterId: counter.id, max: counter.max } };
  const sheet = { ...done.sheet, ...use };
  return {
    ok: true,
    plan: {
      tokens: done.change ? [done.change] : [],
      sheets: Object.keys(sheet).length === 0 ? [] : [{ characterId, ...sheet }],
      spent: [
        {
          ...(economy === 'none' ? { tokenId: token.id } : spentWhole(economy, token.id)),
          ...GIVES[featureId],
        },
      ],
      events: [...said, ...done.events],
      result: {},
    },
  };
}
