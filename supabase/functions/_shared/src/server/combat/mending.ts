// Generated from src/server/combat/mending.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { DirectSpell } from '../../domain/character/DirectSpell.ts';
import { SORCERY_POINTS } from '../../domain/character/spellSlots.ts';
import { isFixedDamage, plusDamage } from '../../domain/dice/plainDamage.ts';
import type { AwardLine } from '../../domain/gamelog/award.ts';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { EventActor } from '../gamelog/ports.ts';
import { effectLines, groupSees } from './combatLog.ts';
import type { CombatRollFailure, RollDice } from './combatRoller.ts';
import { healed } from './healing.ts';
import type { LastingEffect } from './lastingEffects.ts';
import type { CombatEvent, SheetChange, TokenChange } from './ports.ts';

type MendContext = {
  actor: EventActor;
  policy: CombatPolicy;
  roll: RollDice;
  nextId(): Promise<string>;
};

export type SpellHeal = { tokenId: string; amount: number; hitPoints: number };

export type Mended = {
  tokens: TokenChange[];
  sheets: SheetChange[];
  events: CombatEvent[];
  told: { heals: SpellHeal[] };
};

export const castLines = (
  actor: EventActor,
  { label }: BoardToken,
  { line, sorceryPoints }: DirectSpell,
): CombatEvent[] => {
  const said = (what: AwardLine): CombatEvent => ({
    actor,
    kind: 'award',
    visibility: 'all',
    body: { who: [label], ...what },
  });
  return [
    ...(line ? [said(line)] : []),
    ...(sorceryPoints
      ? [said({ of: 'sorcery', what: sorceryPoints.name, amount: -sorceryPoints.cost })]
      : []),
  ];
};

/** Its slot, what it is kept up with, and the points of its metamagic one by one. */
export const slotSpent = (
  characterId: string,
  { slot, concentrates, sorceryPoints }: DirectSpell,
  lasting?: LastingEffect,
): SheetChange[] => {
  const { cost = 0, was = 0 } = sorceryPoints ?? {};
  return [
    ...(slot || concentrates
      ? [
          {
            characterId,
            ...(slot && { slot }),
            ...(concentrates && {
              concentration: { ...concentrates, ...(lasting && { lasting }) },
            }),
          },
        ]
      : []),
    ...Array.from({ length: cost }, (_, paid) => ({
      characterId,
      slot: { key: SORCERY_POINTS, was: was + paid },
    })),
  ];
};

/** Rolled once for all, and once for each. */
export async function mend(
  ctx: MendContext,
  { name, dice, modifier, healsCaster = 0 }: DirectSpell,
  targets: readonly BoardToken[],
  caster: BoardToken,
): Promise<
  { ok: true; done: Mended } | { ok: false; error: 'at_full_health' | CombatRollFailure }
> {
  if (targets.every(({ hpCurrent, hpMax }) => hpCurrent === hpMax)) {
    return { ok: false, error: 'at_full_health' };
  }
  const spec = plusDamage(dice, modifier);
  let total = Number(spec);
  if (!isFixedDamage(spec)) {
    const rolled = await ctx.roll({
      spec,
      purpose: name,
      visibility: groupSees([caster]) ? 'public' : 'gm',
    });
    if (!rolled.ok) return rolled;
    total = rolled.roll.total;
  }
  const events: CombatEvent[] = [];
  const mended = new Map<string, { change: TokenChange; sheet: SheetChange | null }>();
  const heals: SpellHeal[] = [];
  const heal = async (target: BoardToken, by: number) => {
    const before = mended.get(target.id)?.change;
    const now = { ...target, hpCurrent: before?.hpCurrent ?? target.hpCurrent };
    const { change, sheet, gained } = healed(ctx.policy, now, Math.max(0, by));
    if (gained <= 0) return;
    const effect = { what: 'heal', amount: gained } as const;
    events.push(...(await effectLines(ctx.actor, effect, target, caster, ctx.nextId)));
    mended.set(target.id, { change: { ...before, ...change }, sheet });
    heals.push({ tokenId: target.id, amount: gained, hitPoints: change.hpCurrent as number });
  };
  for (const target of new Set(targets)) await heal(target, total);
  if (heals.some(({ tokenId }) => tokenId !== caster.id)) await heal(caster, healsCaster);
  const done = [...mended.values()];
  return {
    ok: true,
    done: {
      tokens: done.map(({ change }) => change),
      sheets: done.flatMap(({ sheet }) => sheet ?? []),
      events,
      told: { heals },
    },
  };
}
