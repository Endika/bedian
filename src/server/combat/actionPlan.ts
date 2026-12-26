import { CLASS_FEATURES, type ClassFeatureId } from '../../domain/character/ClassFeatures';
import type { ActionAct } from './actBody';
import type { PlanReply } from './actContext';
import { effectLines } from './combatLog';
import { leftOf, spentWhole } from './economy';
import { planFeature } from './featurePlan';
import type { FeatureResult } from './featureUse';
import type { SpentChange, TokenChange } from './ports';
import type { SaveContext } from './savePlan';

const isClassFeature = (action: ActionAct['action']): action is ClassFeatureId =>
  (CLASS_FEATURES as readonly string[]).includes(action);

const SPENT_BY: Record<'dash' | 'disengage' | 'dodge' | 'other', Omit<SpentChange, 'tokenId'>> = {
  dash: { dashes: 1 },
  disengage: { disengaged: true },
  dodge: { dodging: true },
  other: {},
};

/**
 * An action of the turn that is not an attack: dash, disengage, dodge or one the rules of the table do not name (binding a wound,
 * using an object), which only says that the creature acts; they all take the action (or the bonus action),
 * or standing up from prone, which takes no action and costs a part of the movement of the turn. A feature of the class
 * of the character is asked for in the same way: see `planFeature`.
 */
export async function planAction(
  ctx: SaveContext,
  act: ActionAct,
): Promise<PlanReply<FeatureResult>> {
  const { action } = act;
  if (isClassFeature(action)) return planFeature(ctx, action, act);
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
