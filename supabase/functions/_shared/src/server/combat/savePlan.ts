// Generated from src/server/combat/savePlan.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Defences } from '../../domain/mechanics/CombatPolicy.ts';
import type { SaveAct } from './actBody.ts';
import type { ActContext, PlanReply } from './actContext.ts';
import { attackSpec, isFixed } from './attackDice.ts';
import { effectLines, groupNameOf, groupSees, saveLines } from './combatLog.ts';
import { type Fall, hurt } from './damage.ts';
import { leftOf, spentWhole } from './economy.ts';
import type {
  CombatEvent,
  DamageRoll,
  Fighter,
  FighterSave,
  SheetChange,
  TokenChange,
} from './ports.ts';
import { statusOf } from './standing.ts';

/** What one creature came to under a saving throw. */
export type SaveResult = {
  tokenId: string;
  /** Null when it failed without rolling. */
  total: number | null;
  natural: number | null;
  outcome: 'success' | 'failure';
  damage?: number;
  fell?: Fall;
};

const NO_DEFENCES: Defences = { immunities: [], resistances: [], vulnerabilities: [] };

function chosenSave(source: SaveAct['source'], fighter: Fighter): FighterSave | null {
  if ('custom' in source) {
    const { abilityId, dc, damage, damageTypeId, halfOnSuccess, conditionId } = source.custom;
    return {
      id: 'custom',
      name: 'Efecto',
      abilityId,
      dc,
      damage: damage === null || damageTypeId === null ? [] : [{ dice: damage, damageTypeId }],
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
  if (found.some((token) => token.copyOf !== null || ['down', 'dead'].includes(statusOf(token)))) {
    return { ok: false, error: 'invalid_target' };
  }

  const fighters = await ctx.fighters.of(board.profileId, [caster, ...found]);
  const save = chosenSave(act.source, fighters.get(caster.id) as Fighter);
  if (!save) return { ok: false, error: 'unknown_attack' };
  const allowance = policy.allowance(
    { speedFeet: caster.speedFeet, attacksPerAction: 1 },
    { conditions: caster.conditions, exhaustion: caster.exhaustion, dodging: row.dodging },
  );
  const economy = leftOf(act.economy, row, allowance, true);
  if (economy !== 'ok') return { ok: false, error: economy };

  const name = groupNameOf([caster]);
  const visibility = groupSees([caster]) ? 'public' : 'gm';
  const dealt: { damageTypeId: string; total: number }[] = [];
  for (const { dice, damageTypeId } of save.damage as readonly DamageRoll[]) {
    if (isFixed(dice)) {
      dealt.push({ damageTypeId, total: Number(dice) });
      continue;
    }
    const rolled = await ctx.roll({
      spec: dice,
      purpose: name === null ? 'Daño' : `Daño de ${name}`,
      visibility,
    });
    if (!rolled.ok) return rolled;
    dealt.push({ damageTypeId, total: Math.max(0, rolled.roll.total) });
  }

  const events: CombatEvent[] = [];
  const tokens: TokenChange[] = [];
  const sheets: SheetChange[] = [];
  const saves: SaveResult[] = [];
  const conditionId = 'custom' in act.source ? act.source.custom.conditionId : null;
  for (const target of found) {
    const theirs = fighters.get(target.id) as Fighter;
    const targetRow = combat.combatants.find(({ tokenId }) => tokenId === target.id);
    const state = {
      conditions: target.conditions,
      exhaustion: target.exhaustion,
      dodging: targetRow?.dodging ?? false,
    };
    const mode = policy.saveMode(state, save.abilityId);
    let result: SaveResult;
    if (mode.autoFail) {
      result = { tokenId: target.id, total: null, natural: null, outcome: 'failure' };
    } else {
      const bonus = (theirs.saveBonuses?.[save.abilityId] ?? 0) + mode.penalty;
      const rolled = await ctx.roll({
        spec: attackSpec(mode.mode, bonus),
        purpose: 'Salvación',
        visibility: groupSees([target]) ? 'public' : 'gm',
      });
      if (!rolled.ok) return rolled;
      const { roll } = rolled;
      const passes = policy.savePasses(roll.total, save.dc, mode);
      result = {
        tokenId: target.id,
        total: roll.total,
        natural: roll.natural,
        outcome: passes ? 'success' : 'failure',
      };
      events.push(
        ...(await saveLines(
          ctx.actor,
          { roll, label: save.name, dc: save.dc, outcome: result.outcome },
          target,
          caster,
          ctx.nextId,
        )),
      );
    }

    const failed = result.outcome === 'failure';
    const lost = dealt.map(({ damageTypeId, total }) => ({
      damageTypeId,
      amount: policy.afterDefences(
        failed ? total : save.halfOnSuccess ? Math.floor(total / 2) : 0,
        damageTypeId,
        theirs.defences ?? NO_DEFENCES,
      ),
    }));
    const amount = lost.reduce((sum, one) => sum + one.amount, 0);
    for (const { damageTypeId, amount: each } of lost.filter(({ amount: n }) => n > 0)) {
      events.push(
        ...(await effectLines(
          ctx.actor,
          { what: 'damage', amount: each, damageTypeId },
          target,
          caster,
          ctx.nextId,
        )),
      );
    }
    const harm =
      amount > 0 && target.hpCurrent !== null
        ? hurt(policy, target, amount, {
            crit: false,
            temporaryHitPoints: theirs.temporaryHitPoints ?? 0,
          })
        : null;
    const conditions = [
      ...(harm?.token.conditions ?? target.conditions),
      ...(failed && conditionId !== null ? [conditionId] : []),
    ].filter((one, at, all) => all.indexOf(one) === at);
    const gained = failed && conditionId !== null && !target.conditions.includes(conditionId);
    const change: TokenChange | null =
      harm || gained
        ? {
            ...(harm?.token ?? { id: target.id }),
            ...(gained || harm?.fainted ? { conditions } : {}),
          }
        : null;
    if (change) tokens.push(change);
    if (harm?.sheet) sheets.push(harm.sheet);
    if (harm?.fell)
      events.push(
        ...(await effectLines(ctx.actor, { what: harm.fell }, target, caster, ctx.nextId)),
      );
    if (harm?.fainted) {
      events.push(
        ...(await effectLines(
          ctx.actor,
          { what: 'condition_on', conditionId: 'unconscious' },
          target,
          caster,
          ctx.nextId,
        )),
      );
    }
    if (gained) {
      events.push(
        ...(await effectLines(
          ctx.actor,
          { what: 'condition_on', conditionId },
          target,
          caster,
          ctx.nextId,
        )),
      );
    }
    saves.push({
      ...result,
      ...(dealt.length > 0 ? { damage: amount } : {}),
      ...(harm?.fell ? { fell: harm.fell } : {}),
    });
  }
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
