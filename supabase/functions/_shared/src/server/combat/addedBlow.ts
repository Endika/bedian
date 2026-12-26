// Generated from src/server/combat/addedBlow.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { canFight } from '../../domain/board/vitalStatus.ts';
import type { AddedBlow } from '../../domain/character/ClassFeatures.ts';
import type { ActContext, PlanReply } from './actContext.ts';
import { effectLines, fallLines, groupNameOf, groupSees } from './combatLog.ts';
import { harmTo, lostBy } from './damage.ts';
import { type FeatureResult, type Own, sheetsOf, useOf } from './featureUse.ts';
import {
  type CombatantRow,
  type CombatEvent,
  type Fighter,
  hitIn,
  type SheetChange,
  type TokenChange,
} from './ports.ts';

/** Whether a blow of the turn has landed that nothing has been added to. */
export const hasBareBlow = (row: CombatantRow): boolean =>
  hitIn(row).length > row.marks.filter((mark) => mark === 'added-blow').length;

/** What a feature adds to the last blow of the turn that landed, on whoever took it. */
export async function addToBlow(
  ctx: ActContext,
  feature: Own,
  { damage, conditionId }: AddedBlow,
  said: CombatEvent[],
): Promise<PlanReply<FeatureResult>> {
  const { state, member, policy, actor, nextId } = ctx;
  const { token, row } = member;
  const hitId = hitIn(row).at(-1);
  const target = state.board.tokens.find(({ id }) => id === hitId);
  if (!target || !canFight(target)) return { ok: false, error: 'invalid_target' };
  const events = [...said];
  let change: TokenChange | null = null;
  let sheet: SheetChange | null = null;
  if (damage !== null) {
    const name = groupNameOf([token]);
    const rolled = await ctx.roll({
      spec: damage.dice,
      purpose: name === null ? 'Daño' : `Daño de ${name}`,
      visibility: groupSees([token]) ? 'public' : 'gm',
    });
    if (!rolled.ok) return rolled;
    const { damageTypeId } = damage;
    const theirs = (await ctx.fighters.of(state.board, [target])).get(target.id) as Fighter;
    const amount = lostBy(policy, theirs, damageTypeId, rolled.roll.total);
    const effect = { what: 'damage', amount, damageTypeId } as const;
    events.push(...(await effectLines(actor, effect, target, token, nextId)));
    const harm = harmTo(policy, target, theirs, amount);
    if (harm) {
      events.push(...(await fallLines(actor, harm, target, token, nextId)));
      change = harm.token;
      sheet = harm.sheet;
    }
  }
  if (conditionId !== null && !target.conditions.includes(conditionId)) {
    const effect = { what: 'condition_on', conditionId } as const;
    events.push(...(await effectLines(actor, effect, target, token, nextId)));
    change = { id: target.id, conditions: [...target.conditions, conditionId] };
  }
  return {
    ok: true,
    plan: {
      tokens: change ? [change] : [],
      sheets: sheetsOf(token.characterId as string, sheet, useOf(feature)),
      spent: [{ tokenId: token.id, marks: ['added-blow'] }],
      events,
      result: {},
    },
  };
}
