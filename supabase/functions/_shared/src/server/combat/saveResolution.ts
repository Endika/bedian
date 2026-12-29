// Generated from src/server/combat/saveResolution.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { isFixedDamage } from '../../domain/dice/plainDamage.ts';
import type { CombatPolicy, SaveMode } from '../../domain/mechanics/CombatPolicy.ts';
import type { AbilityId } from '../../domain/rules/RuleProfile.ts';
import type { EventActor } from '../gamelog/ports.ts';
import { rollD20 } from './attackDice.ts';
import { effectLines, fallLines, groupNameOf, groupSees, saveLines } from './combatLog.ts';
import type { CombatRollFailure, RollDice } from './combatRoller.ts';
import { type Fall, harmTo, lostBy } from './damage.ts';
import type {
  CombatEvent,
  DamageRoll,
  Fighter,
  FighterSave,
  SheetChange,
  TokenChange,
} from './ports.ts';

export type SaveResult = {
  tokenId: string;
  /** Null when it failed without rolling. */
  total: number | null;
  natural: number | null;
  outcome: 'success' | 'failure';
  damage?: number;
  fell?: Fall;
};

/** With no `dc` nobody rolls and all take it whole. */
export type Save = Omit<FighterSave, 'id' | 'dc'> & {
  dc: number | null;
  /** The token that rolls it with disadvantage. */
  hinders?: string | undefined;
  /** The one that rolls it with advantage. */
  favours?: string | undefined;
};

export type SaveContext = {
  actor: EventActor;
  policy: CombatPolicy;
  roll: RollDice;
  nextId(): Promise<string>;
};

export type SaveOutcome = {
  events: CombatEvent[];
  tokens: TokenChange[];
  sheets: SheetChange[];
  saves: SaveResult[];
};

type Dealt = { damageTypeId: string; total: number };
type Rolled<T> = ({ ok: true } & T) | { ok: false; error: CombatRollFailure };

/** Rolled once for all targets. */
async function rollDamage(
  ctx: SaveContext,
  damage: readonly DamageRoll[],
  source: BoardToken | null,
  targets: readonly BoardToken[],
): Promise<Rolled<{ dealt: Dealt[] }>> {
  const name = source ? groupNameOf([source]) : null;
  const visibility = groupSees(source ? [source] : targets) ? 'public' : 'gm';
  const dealt: Dealt[] = [];
  for (const { dice, damageTypeId } of damage) {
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
  return { ok: true, dealt };
}

type Target = { token: BoardToken; fighter: Fighter; dodging: boolean };
type Thrown = Pick<SaveResult, 'total' | 'natural' | 'outcome'>;

const modeOf = (
  policy: CombatPolicy,
  { token, fighter, dodging }: Target,
  save: Pick<Save, 'abilityId' | 'conditionId' | 'hinders' | 'favours'>,
): SaveMode =>
  policy.saveMode(
    {
      conditions: token.conditions,
      exhaustion: token.exhaustion,
      dodging,
      saveAdvantages: save.favours === token.id ? [save.abilityId] : fighter.saveAdvantages,
      conditionSaveAdvantages: fighter.conditionSaveAdvantages,
      saveDisadvantage: save.hinders === token.id,
    },
    save.abilityId,
    save.conditionId,
  );

const WORTH = { advantage: 5, normal: 0, disadvantage: -5 } as const;

/** Which of them a target that may choose would roll; the first when they are worth the same. */
export function easiestSave(
  policy: CombatPolicy,
  target: Target,
  [first, second]: readonly [AbilityId, AbilityId],
  conditionId: string | null,
): AbilityId {
  const worth = (abilityId: AbilityId): number =>
    (target.fighter.saveBonuses?.[abilityId] ?? 0) +
    WORTH[modeOf(policy, target, { abilityId, conditionId }).mode];
  return worth(second) > worth(first) ? second : first;
}

async function rollSave(
  ctx: SaveContext,
  { token, fighter, dodging }: Target,
  save: Save,
  source: BoardToken | null,
): Promise<Rolled<{ thrown: Thrown; events: CombatEvent[] }>> {
  const { policy } = ctx;
  const { dc } = save;
  const mode = modeOf(policy, { token, fighter, dodging }, save);
  if (dc === null || mode.autoFail) {
    return { ok: true, thrown: { total: null, natural: null, outcome: 'failure' }, events: [] };
  }
  const bonus = (fighter.saveBonuses?.[save.abilityId] ?? 0) + mode.penalty;
  const rolled = await rollD20(ctx.roll, fighter, {
    mode: mode.mode,
    modifier: bonus,
    purpose: 'Salvación',
    visibility: groupSees([token]) ? 'public' : 'gm',
  });
  if (!rolled.ok) return rolled;
  const { roll } = rolled;
  const outcome = policy.savePasses(roll.total, dc, mode) ? 'success' : 'failure';
  const facts = { roll, label: save.name, dc, outcome } as const;
  return {
    ok: true,
    thrown: { total: roll.total, natural: roll.natural, outcome },
    events: await saveLines(ctx.actor, facts, token, source, ctx.nextId),
  };
}

const takenOf = (total: number, failed: boolean, halfOnSuccess: boolean) =>
  failed ? total : halfOnSuccess ? Math.floor(total / 2) : 0;

async function suffer(
  ctx: SaveContext,
  { token, fighter }: Pick<Target, 'token' | 'fighter'>,
  save: Pick<Save, 'halfOnSuccess' | 'conditionId'>,
  source: BoardToken | null,
  dealt: readonly Dealt[],
  thrown: Thrown,
): Promise<{
  events: CombatEvent[];
  token: TokenChange | null;
  sheet: SheetChange | null;
  save: SaveResult;
}> {
  const { actor, policy, nextId } = ctx;
  const failed = thrown.outcome === 'failure';
  const events: CombatEvent[] = [];
  let amount = 0;
  for (const { damageTypeId, total } of dealt) {
    const taken = takenOf(total, failed, save.halfOnSuccess);
    const lost = lostBy(policy, fighter, damageTypeId, taken);
    amount += lost;
    if (lost <= 0) continue;
    const effect = { what: 'damage', amount: lost, damageTypeId } as const;
    events.push(...(await effectLines(actor, effect, token, source, nextId)));
  }

  const harm = harmTo(policy, token, fighter, amount);
  if (harm) events.push(...(await fallLines(actor, harm, token, source, nextId)));

  const asked = failed ? save.conditionId : null;
  const given = token.conditions.some((id) => id === asked) ? null : (asked ?? null);
  if (given !== null) {
    const effect = { what: 'condition_on', conditionId: given } as const;
    events.push(...(await effectLines(actor, effect, token, source, nextId)));
  }
  const conditions = given !== null && [
    ...new Set([...(harm?.token.conditions ?? token.conditions), given]),
  ];
  return {
    events,
    token:
      harm || conditions
        ? { ...(harm?.token ?? { id: token.id }), ...(conditions && { conditions }) }
        : null,
    sheet: harm?.sheet ?? null,
    save: {
      tokenId: token.id,
      ...thrown,
      ...(dealt.length > 0 ? { damage: amount } : {}),
      ...(harm?.fell ? { fell: harm.fell } : {}),
    },
  };
}

/** No saving throw spares it; who loses nothing by it lands on its feet. Writes nothing. */
export async function resolveFall(
  ctx: SaveContext,
  token: BoardToken,
  fighter: Fighter,
  dice: string,
): Promise<Rolled<SaveOutcome>> {
  const fall = [{ dice, damageTypeId: 'bludgeoning' }];
  const damage = await rollDamage(ctx, fall, null, [token]);
  if (!damage.ok) return damage;
  const [{ damageTypeId, total }] = damage.dealt as [Dealt];
  const hurts = lostBy(ctx.policy, fighter, damageTypeId, total) > 0;
  // Stryker disable next-line BooleanLiteral: equivalent, a fall is always a failure
  const save = { halfOnSuccess: false, conditionId: hurts ? 'prone' : null };
  const thrown = { total: null, natural: null, outcome: 'failure' } as const;
  const { events, ...left } = await suffer(
    ctx,
    { token, fighter },
    save,
    null,
    damage.dealt,
    thrown,
  );
  return {
    ok: true,
    events,
    tokens: left.token ? [left.token] : [],
    sheets: left.sheet ? [left.sheet] : [],
    saves: [left.save],
  };
}

/** `source` is null for a trap or a ruling. Writes nothing. */
export async function resolveSaves(
  ctx: SaveContext,
  fighters: ReadonlyMap<string, Fighter>,
  request: {
    save: Save;
    source: BoardToken | null;
    targets: readonly BoardToken[];
    dodging?(tokenId: string): boolean;
  },
): Promise<Rolled<SaveOutcome>> {
  const { save, source, targets, dodging } = request;
  const damage = await rollDamage(ctx, save.damage, source, targets);
  if (!damage.ok) return damage;

  const outcome: SaveOutcome = { events: [], tokens: [], sheets: [], saves: [] };
  for (const token of targets) {
    const target = {
      token,
      fighter: fighters.get(token.id) as Fighter,
      dodging: dodging?.(token.id) ?? false,
    };
    const thrown = await rollSave(ctx, target, save, source);
    if (!thrown.ok) return thrown;
    const suffered = await suffer(ctx, target, save, source, damage.dealt, thrown.thrown);
    outcome.events.push(...thrown.events, ...suffered.events);
    if (suffered.token) outcome.tokens.push(suffered.token);
    if (suffered.sheet) outcome.sheets.push(suffered.sheet);
    outcome.saves.push(suffered.save);
  }
  return { ok: true, ...outcome };
}
