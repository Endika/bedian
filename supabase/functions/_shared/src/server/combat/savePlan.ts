// Generated from src/server/combat/savePlan.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { canFight } from '../../domain/board/vitalStatus.ts';
import type { SaveAct } from './actBody.ts';
import type { ActContext, PlanReply } from './actContext.ts';
import { leftOf, spentWhole } from './economy.ts';
import type { Fighter } from './ports.ts';
import { resolveSaves, type Save, type SaveResult } from './saveResolution.ts';

export type { SaveResult } from './saveResolution.ts';

function chosenSave(source: SaveAct['source'], fighter: Fighter): Save | null {
  if ('custom' in source) {
    const { abilityId, dc, damage, damageTypeId, halfOnSuccess, conditionId } = source.custom;
    return {
      name: 'Efecto',
      abilityId,
      dc,
      damage: damage === null ? [] : [{ dice: damage, damageTypeId: damageTypeId as string }],
      halfOnSuccess,
      conditionId,
    };
  }
  return fighter.saves?.find(({ id }) => id === source.entry) ?? null;
}

/**
 * The saving throw of several creatures against one effect of the creature of the turn, for the game master: the
 * damage is rolled once and each target rolls its own save; a failure takes all of it, a success half or nothing.
 * A creature that fails without a roll (paralysed, say) takes the failure as it is. Nothing is written here.
 */
export async function planSave(
  ctx: ActContext,
  act: SaveAct,
): Promise<PlanReply<{ saves: SaveResult[] }>> {
  const { state, member, policy, role } = ctx;
  const { board, combat } = state;
  const { token: caster, row } = member;
  if (role !== 'gm') return { ok: false, error: 'forbidden' };

  const targets = act.targetIds.map((id) => board.tokens.find((token) => token.id === id));
  if (targets.some((token) => !token)) return { ok: false, error: 'target_not_found' };
  const found = targets as NonNullable<(typeof targets)[number]>[];
  if (found.some((token) => token.copyOf !== null || !canFight(token))) {
    return { ok: false, error: 'invalid_target' };
  }

  const fighters = await ctx.fighters.of(board.profileId, [caster, ...found]);
  const save = chosenSave(act.source, fighters.get(caster.id) as Fighter);
  if (!save) return { ok: false, error: 'unknown_attack' };
  const allowance = policy.allowance(
    { speedFeet: caster.speedFeet, attacksPerAction: 1 },
    { conditions: caster.conditions, exhaustion: caster.exhaustion, dodging: row.dodging },
  );
  const economy = leftOf(act.economy, row, allowance);
  if (economy !== 'ok') return { ok: false, error: economy };

  const resolved = await resolveSaves(ctx, fighters, {
    save,
    source: caster,
    targets: found,
    dodging: (id) => combat.combatants.find(({ tokenId }) => tokenId === id)?.dodging ?? false,
  });
  if (!resolved.ok) return resolved;
  const { events, tokens, sheets, saves } = resolved;
  if (events.length === 0) return { ok: false, error: 'invalid_request' };

  return {
    ok: true,
    plan: {
      tokens,
      sheets,
      spent: [spentWhole(act.economy, caster.id)],
      events,
      result: { saves },
    },
  };
}
