// Generated from src/server/combat/actionPlan.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { CLASS_FEATURES, type ClassFeatureId } from '../../domain/character/ClassFeatures.ts';
import type { ActionAct } from './actBody.ts';
import type { PlanReply } from './actContext.ts';
import { effectLines } from './combatLog.ts';
import { leftOf, spentWhole } from './economy.ts';
import { planFeature } from './featurePlan.ts';
import type { FeatureResult } from './featureUse.ts';
import { isHold, planHold } from './holdPlan.ts';
import type { SpentChange, TokenChange } from './ports.ts';
import type { SaveContext } from './savePlan.ts';

const isClassFeature = (action: ActionAct['action']): action is ClassFeatureId =>
  (CLASS_FEATURES as readonly string[]).includes(action);

const SPENT_BY: Record<'dash' | 'disengage' | 'dodge' | 'other', Omit<SpentChange, 'tokenId'>> = {
  dash: { dashes: 1 },
  disengage: { disengaged: true },
  dodge: { dodging: true },
  other: {},
};

/** Standing up takes movement, not the action. */
export async function planAction(
  ctx: SaveContext,
  act: ActionAct,
): Promise<PlanReply<FeatureResult>> {
  const { action } = act;
  if (isClassFeature(action)) return planFeature(ctx, action, act);
  if (isHold(action)) return planHold(ctx, action, act.targetId);
  const { member, policy, actor } = ctx;
  const { token, row } = member;
  const allowance = policy.allowance(
    { speedFeet: token.speedFeet, attacksPerAction: 1 },
    { conditions: token.conditions, exhaustion: token.exhaustion, dodging: row.dodging },
  );

  if (action === 'stand') {
    if (!token.conditions.includes('prone')) return { ok: false, error: 'not_prone' };
    if (!allowance.canAct) return { ok: false, error: 'cannot_act' };
    const left = allowance.movementFeet + row.dashes * allowance.dashFeet - row.movedFeet;
    if (left < allowance.standUpFeet) return { ok: false, error: 'nothing_left' };
    const change: TokenChange = {
      id: token.id,
      conditions: token.conditions.filter((one) => one !== 'prone'),
    };
    return {
      ok: true,
      plan: {
        tokens: [change],
        sheets: [],
        spent: [{ tokenId: token.id, movedFeet: allowance.standUpFeet }],
        events: await effectLines(
          actor,
          { what: 'condition_off', conditionId: 'prone' },
          token,
          null,
          ctx.nextId,
        ),
        result: {},
      },
    };
  }

  const free = leftOf(act.economy, row, allowance);
  if (free !== 'ok') return { ok: false, error: free };
  return {
    ok: true,
    plan: {
      tokens: [],
      sheets: [],
      spent: [{ ...spentWhole(act.economy, token.id), ...SPENT_BY[action] }],
      events: await effectLines(
        actor,
        action === 'other' ? { what: 'action' } : { what: 'action', actionId: action },
        token,
        null,
        ctx.nextId,
      ),
      result: {},
    },
  };
}
