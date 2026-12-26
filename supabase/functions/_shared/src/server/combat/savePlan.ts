// Generated from src/server/combat/savePlan.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type AreaShape, type AreaTemplate, areaCells } from '../../domain/board/areaCells.ts';
import { isShownToPlayers } from '../../domain/board/BoardToken.ts';
import type { GridMap } from '../../domain/board/GridMap.ts';
import { canFight } from '../../domain/board/vitalStatus.ts';
import { abilityName } from '../../domain/mechanics/abilityNames.ts';
import type { SaveAct } from './actBody.ts';
import { type ActContext, mayMakeUp, type PlanReply } from './actContext.ts';
import { areaLines } from './combatLog.ts';
import { leftOf, spentWhole } from './economy.ts';
import type { Fighter } from './ports.ts';
import { resolveSaves, type Save, type SaveResult } from './saveResolution.ts';

export type { SaveResult } from './saveResolution.ts';

/** What a saving throw is worked out with: the act's context, and what the party sees of the map as the area of the effect is told. */
export type SaveContext = ActContext & {
  /** The numbers of the cells of the map that the party makes out now. */
  seenNow(): ReadonlySet<number>;
};

function chosenSave(source: SaveAct['source'], fighter: Fighter): Save | null {
  if ('custom' in source) {
    const { abilityId, dc, damage, damageTypeId, halfOnSuccess, conditionId } = source.custom;
    return {
      name: abilityName(abilityId),
      abilityId,
      dc,
      damage: damage === null ? [] : [{ dice: damage, damageTypeId: damageTypeId as string }],
      halfOnSuccess,
      conditionId,
    };
  }
  return fighter.saves?.find(({ id }) => id === source.entry) ?? null;
}

const isOn = ({ width, height }: GridMap, x: number, y: number): boolean => x < width && y < height;

/** The shape of an area and the cells it covers on the map, or null when it starts or aims outside it. */
function areaOn(map: GridMap, area: AreaTemplate): { shape: AreaShape; cells: number[] } | null {
  const { x, y, aim } = area;
  if (!isOn(map, x, y) || (aim !== undefined && !isOn(map, aim.x, aim.y))) return null;
  return { shape: area.shape, cells: areaCells(area, map) };
}

/**
 * The saving throw of several creatures against one effect of the creature of the turn, for the game master or a companion with its own spells: the
 * damage is rolled once and each target rolls its own save; a failure takes all of it, a success half or nothing.
 * A creature that fails without a roll (paralysed, say) takes the failure as it is. Nothing is written here.
 */
export async function planSave(
  ctx: SaveContext,
  act: SaveAct,
): Promise<PlanReply<{ saves: SaveResult[] }>> {
  const { state, member, policy, role } = ctx;
  const { board, combat } = state;
  const { token: caster, row } = member;
  if (!mayMakeUp(ctx)) return { ok: false, error: 'forbidden' };

  const targets = act.targetIds.map((id) => board.tokens.find((token) => token.id === id));
  if (targets.some((token) => !token || (role === 'player' && !isShownToPlayers(token))))
    return { ok: false, error: 'target_not_found' };
  const found = targets as NonNullable<(typeof targets)[number]>[];
  if (found.some((token) => token.copyOf !== null || !canFight(token))) {
    return { ok: false, error: 'invalid_target' };
  }

  const area = act.area ? areaOn(board.map, act.area) : undefined;
  if (area === null) return { ok: false, error: 'invalid_request' };

  const fighters = await ctx.fighters.of(board, [caster, ...found]);
  const save = chosenSave(act.source, fighters.get(caster.id) as Fighter);
  if (!save) return { ok: false, error: 'unknown_attack' };
  const allowance = policy.allowance(
    { speedFeet: caster.speedFeet, attacksPerAction: 1 },
    { conditions: caster.conditions, exhaustion: caster.exhaustion, dodging: row.dodging },
  );
  const economy = leftOf(act.economy, row, allowance);
  if (economy !== 'ok') return { ok: false, error: economy };

  // Written before the saves: its ids must not tell how many targets there are, some of which the group does not see.
  const drawn =
    area === undefined
      ? []
      : await areaLines(
          ctx.actor,
          {
            shape: area.shape,
            damageTypeId: save.damage[0]?.damageTypeId ?? null,
            cells: area.cells,
            seen: ctx.seenNow(),
          },
          caster,
          ctx.nextId,
        );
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
      events: [...drawn, ...events],
      result: { saves },
    },
  };
}
