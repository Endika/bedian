// Generated from src/server/combat/aftermath.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { fields, list, nullable, reader, whole } from '../../domain/shared/schema.ts';
import { uuid } from '../body.ts';
import { plainDamage, shortName, slug } from './actBody.ts';
import { createBlows } from './blows.ts';
import {
  ATTEMPTS,
  againstSave,
  createLastingEffects,
  type Hit,
  type LastingDeps,
  type LastingEffects,
  NO_SAVE,
  rollsFor,
  type TurnEdge,
  turnEdge,
} from './lastingEffects.ts';
import { createLostHold } from './lostHold.ts';
import type { CombatantRow, CombatEvent } from './ports.ts';
import { resolveSaves, type Save, type SaveResult } from './saveResolution.ts';
import { isUp } from './standing.ts';
import type { FlowContext, State } from './turnFlow.ts';
import { idsFromKey } from './uuidFromKey.ts';

const aftermath = fields({
  name: shortName,
  casterId: uuid,
  when: turnEdge,
  /** The first round in which it may come. */
  from: whole(1, Number.MAX_SAFE_INTEGER),
  damage: fields({ dice: plainDamage, damageTypeId: slug }),
  /** What ends it; null comes once. */
  save: nullable(againstSave),
});

/** What a creature will still suffer as its turns go by, with nobody keeping it up. */
export type Aftermath = ReturnType<typeof aftermath>;

/** Null when it is not a list of them. */
export const readAftermath = reader(list(aftermath));

/** That spell of that caster starts again instead of coming twice. */
export const withAftermath = (
  { aftermath: had }: Pick<CombatantRow, 'aftermath'>,
  one: Aftermath,
): Aftermath[] => [
  ...had.filter(({ name, casterId }) => name !== one.name || casterId !== one.casterId),
  one,
];

/** All that comes to a creature at that edge of its turn, written at once and keyed so it never comes twice. */
function createAftermathPlay(deps: Omit<LastingDeps, 'effects'>) {
  const { store, combats, fighters, sha256 } = deps;

  return async (
    ctx: FlowContext,
    combat: State['combat'],
    tokenId: string,
    when: TurnEdge,
  ): Promise<Hit> => {
    const row = combat.combatants.find((one) => one.tokenId === tokenId) as CombatantRow;
    const due = row.aftermath.filter((one) => one.when === when && one.from <= combat.round);
    if (due.length === 0) return 'none';
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const board = await store.load(combat.boardId);
      if (!board) return 'none';
      const ids = idsFromKey(sha256, `aftermath:${combat.id}:${combat.round}:${when}:${tokenId}`);
      const requestKey = await ids();
      if (await combats.done(combat.campaignId, requestKey)) return 'done';
      const blows = createBlows(board);
      const worn = blows.fightersFrom(fighters);
      const saving = {
        actor: ctx.actor,
        policy: ctx.policy,
        nextId: ids,
        roll: rollsFor(deps, ctx, combat, ids),
      };
      const events: CombatEvent[] = [];
      const over = new Set<Aftermath>();
      for (const one of due) {
        const { name, casterId, damage, save } = one;
        const source = board.tokens.find(({ id }) => id === casterId) ?? null;
        const suffers = async (more: Pick<Save, 'abilityId' | 'dc' | 'damage'>) => {
          const now = blows.board();
          const target = now.tokens.find(({ id }) => id === tokenId);
          if (!target || !isUp(target)) return null;
          // Stryker disable BooleanLiteral: equivalent, the damage comes with no save and the save with no damage
          const hit = await resolveSaves(saving, await worn.of(now, [target]), {
            save: { name, halfOnSuccess: false, ...more },
            source,
            targets: [target],
          });
          // Stryker restore BooleanLiteral
          if (hit.ok) {
            blows.add(hit);
            events.push(...hit.events);
          }
          return hit;
        };
        const burnt = await suffers({ ...NO_SAVE, damage: [damage] });
        if (burnt === null) break;
        if (!burnt.ok) return burnt.error;
        if (save === null) {
          over.add(one);
          continue;
        }
        const thrown = await suffers({ ...save, damage: [] });
        if (thrown === null) break;
        if (!thrown.ok) return thrown.error;
        if ((thrown.saves[0] as SaveResult).outcome === 'success') over.add(one);
      }
      if (events.length === 0) return 'none';
      const applied = await combats.apply({
        combatId: combat.id,
        round: combat.round,
        position: combat.position,
        requestKey,
        boardId: board.id,
        boardVersion: board.version,
        tokens: blows.tokens(),
        sheets: blows.sheets(),
        spent: [{ tokenId, aftermath: row.aftermath.filter((one) => !over.has(one)) }],
        events,
      });
      if (applied.applied || applied.reason === 'replayed') return 'done';
      if (applied.reason === 'turn_moved') return 'moved';
    }
    return 'unavailable';
  };
}

/** What the kept up spells do, then what comes later to each and whether it is still held. */
export function createTurnHarm(deps: LastingDeps): LastingEffects {
  const lasting = createLastingEffects(deps);
  const later = createAftermathPlay(deps);
  const lostHold = createLostHold(deps);

  return async (ctx, combat, board, tokenIds, when) => {
    let outcome = await lasting(ctx, combat, board, tokenIds, when);
    for (const tokenId of tokenIds) {
      if (outcome !== 'none' && outcome !== 'done') return outcome;
      const hit = await later(ctx, combat, tokenId, when);
      if (hit !== 'none') outcome = hit;
    }
    if (when === 'end') return outcome;
    for (const tokenId of tokenIds) {
      if (outcome !== 'none' && outcome !== 'done') return outcome;
      const freed = await lostHold(ctx, combat, tokenId);
      if (freed !== 'none') outcome = freed;
    }
    return outcome;
  };
}
