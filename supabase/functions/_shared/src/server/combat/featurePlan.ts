// Generated from src/server/combat/featurePlan.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isShownToPlayers } from '../../domain/board/BoardToken.ts';
import type { CountedFeatureId } from '../../domain/character/ClassFeatures.ts';
import type { ActContext, PlanReply } from './actContext.ts';
import { effectLines } from './combatLog.ts';
import { leftOf, spentWhole } from './economy.ts';
import { vitalOf } from './standing.ts';

/**
 * A feature a character counts between rests: Second Wind, which takes the bonus action and heals what it rolls, or
 * Action Surge, which gives the action of the turn back once it is spent, once a turn at most.
 */
export async function planFeature(
  ctx: ActContext,
  featureId: CountedFeatureId,
): Promise<PlanReply<object>> {
  const { member, policy, actor } = ctx;
  const { token, row } = member;
  const fighter = (await ctx.fighters.of(ctx.state.board, [token])).get(token.id);
  const feature = fighter?.features?.find(({ id }) => id === featureId);
  if (!fighter || !feature || token.characterId === null)
    return { ok: false, error: 'unknown_feature' };
  if (feature.spent >= feature.max) return { ok: false, error: 'no_uses_left' };
  const allowance = policy.allowance(
    { speedFeet: token.speedFeet, attacksPerAction: fighter.attacksPerAction },
    { conditions: token.conditions, exhaustion: token.exhaustion, dodging: row.dodging },
  );
  const use = { featureId, max: feature.max };
  const said = await effectLines(
    actor,
    { what: 'action', actionId: featureId },
    token,
    null,
    ctx.nextId,
  );

  if (feature.healing === undefined) {
    const action = leftOf('action', row, allowance);
    if (action === 'cannot_act') return { ok: false, error: action };
    if (row.surged) return { ok: false, error: 'nothing_left' };
    if (action === 'ok') return { ok: false, error: 'action_left' };
    return {
      ok: true,
      plan: {
        tokens: [],
        sheets: [{ characterId: token.characterId, use }],
        spent: [{ tokenId: token.id, surged: true }],
        events: said,
        result: {},
      },
    };
  }

  const bonus = leftOf('bonus', row, allowance);
  if (bonus !== 'ok') return { ok: false, error: bonus };
  const max = token.hpMax as number;
  const before = vitalOf(token);
  if (before.hitPoints >= max) return { ok: false, error: 'at_full_health' };
  const rolled = await ctx.roll({
    spec: feature.healing,
    purpose: 'Tomar aliento',
    visibility: isShownToPlayers(token) ? 'public' : 'gm',
  });
  if (!rolled.ok) return rolled;
  const { hitPoints } = policy.onHeal(before, rolled.roll.total, max);
  const healed = await effectLines(
    actor,
    { what: 'heal', amount: hitPoints - before.hitPoints },
    token,
    null,
    ctx.nextId,
  );
  return {
    ok: true,
    plan: {
      tokens: [{ id: token.id, hpCurrent: hitPoints }],
      sheets: [{ characterId: token.characterId, current: hitPoints, use }],
      spent: [spentWhole('bonus', token.id)],
      events: [...said, ...healed],
      result: {},
    },
  };
}
