// Generated from src/server/combat/saveResolution.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { isFixedDamage } from '../../domain/dice/plainDamage.ts';
import type { CombatPolicy, Defences } from '../../domain/mechanics/CombatPolicy.ts';
import type { EventActor } from '../gamelog/ports.ts';
import { attackSpec } from './attackDice.ts';
import { effectLines, groupNameOf, groupSees, saveLines } from './combatLog.ts';
import type { CombatRoll, CombatRollFailure } from './combatRoller.ts';
import { type Fall, hurt } from './damage.ts';
import type {
  CombatEvent,
  DamageRoll,
  Fighter,
  FighterSave,
  SheetChange,
  TokenChange,
} from './ports.ts';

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

export type Save = Omit<FighterSave, 'id'>;

/** What a saving throw is worked out with: the rules, the means to roll and to name the lines. */
export type SaveContext = {
  actor: EventActor;
  policy: CombatPolicy;
  roll(request: {
    spec: string;
    purpose: string;
    visibility: 'public' | 'gm';
  }): Promise<{ ok: true; roll: CombatRoll } | { ok: false; error: CombatRollFailure }>;
  nextId(): Promise<string>;
};

export type SaveOutcome = {
  events: CombatEvent[];
  tokens: TokenChange[];
  sheets: SheetChange[];
  saves: SaveResult[];
};

const NO_DEFENCES: Defences = { immunities: [], resistances: [], vulnerabilities: [] };

/**
 * The saving throw of several creatures against one effect, for the game master: the damage is rolled once and each
 * target rolls its own save; a failure takes all of it, a success half or nothing. A creature that fails without a roll
 * (paralysed, say) takes the failure as it is. `source` is the creature that causes it, or null for a trap or a ruling.
 * Nothing is written here.
 */
export async function resolveSaves(
  ctx: SaveContext,
  fighters: ReadonlyMap<string, Fighter>,
  request: {
    save: Save;
    source: BoardToken | null;
    targets: readonly BoardToken[];
    /** Whether a target is dodging; left out, none is. */
    dodging?(tokenId: string): boolean;
  },
): Promise<({ ok: true } & SaveOutcome) | { ok: false; error: CombatRollFailure }> {
  const { actor, policy, nextId } = ctx;
  const { save, source, targets, dodging } = request;
  const involved = source ? [source] : targets;
  const name = source ? groupNameOf([source]) : null;
  const visibility = groupSees(involved) ? 'public' : 'gm';
  const dealt: { damageTypeId: string; total: number }[] = [];
  for (const { dice, damageTypeId } of save.damage as readonly DamageRoll[]) {
    if (isFixedDamage(dice)) {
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
  const conditionId = save.conditionId ?? null;
  for (const target of targets) {
    const theirs = fighters.get(target.id) as Fighter;
    const state = {
      conditions: target.conditions,
      exhaustion: target.exhaustion,
      dodging: dodging?.(target.id) ?? false,
      saveAdvantages: theirs.saveAdvantages,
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
          actor,
          { roll, label: save.name, dc: save.dc, outcome: result.outcome },
          target,
          source,
          nextId,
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
          actor,
          { what: 'damage', amount: each, damageTypeId },
          target,
          source,
          nextId,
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
    const given = failed && !target.conditions.includes(conditionId as string) ? conditionId : null;
    const gains =
      given === null
        ? {}
        : { conditions: [...new Set([...(harm?.token.conditions ?? target.conditions), given])] };
    if (harm) {
      tokens.push({ ...harm.token, ...gains });
    } else if (given !== null) {
      tokens.push({ id: target.id, ...gains });
    }
    if (harm?.sheet) sheets.push(harm.sheet);
    if (harm?.fell)
      events.push(...(await effectLines(actor, { what: harm.fell }, target, source, nextId)));
    if (harm?.fainted) {
      events.push(
        ...(await effectLines(
          actor,
          { what: 'condition_on', conditionId: 'unconscious' },
          target,
          source,
          nextId,
        )),
      );
    }
    if (given !== null) {
      events.push(
        ...(await effectLines(
          actor,
          { what: 'condition_on', conditionId: given },
          target,
          source,
          nextId,
        )),
      );
    }
    saves.push({
      ...result,
      ...(dealt.length > 0 ? { damage: amount } : {}),
      ...(harm?.fell ? { fell: harm.fell } : {}),
    });
  }
  return { ok: true, events, tokens, sheets, saves };
}
