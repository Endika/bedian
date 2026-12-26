// Generated from src/server/rest/restPreview.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { DayCost, Surroundings } from '../../domain/mechanics/NeedsPolicy.ts';
import type { LongRestKind, RestPolicy } from '../../domain/mechanics/RestPolicy.ts';
import { type Travel, travel as travelOf, unrolled } from './journey.ts';
import {
  dinersOf,
  fateOfNight,
  type NeedsPreview,
  type SleepPreview,
  wakesWith,
} from './needsPlan.ts';
import { type PreviewBody, parsePreviewBody } from './restBody.ts';
import {
  type DiceCount,
  diceOf,
  type Member,
  type Readable,
  restersOf,
  takesPart,
} from './restPlan.ts';
import {
  counting,
  type RestError,
  readIdleTable,
  refusalOf,
  sleeping,
  type Table,
  type TableDeps,
} from './restTable.ts';

export type PreviewMember = {
  characterId: string;
  name: string;
  /** `unreadable`: a sheet the table cannot read. */
  kind: LongRestKind | 'unreadable';
  /** All who can take part, unless the request names others. */
  chosen: boolean;
  /** Null for a sheet that cannot be read. */
  hitPoints: { from: number; to: number; max: number } | null;
  temporaryHitPoints: { from: number; to: number } | null;
  exhaustion: { from: number; to: number } | null;
  /** Null when none are rolled. */
  dice: string | null;
  short: { starts: boolean; dice: DiceCount[] };
};

export type JourneyPreview = {
  asked: number;
  /** Fewer than asked when it stops before a night in which somebody could die. */
  days: number;
  /** Null when it does not stop. */
  stop: { day: number; characterIds: readonly string[] } | null;
  /** By whose they are. */
  rations: { fromId: string; count: number }[];
  /** `from` is the first day short, null if never. */
  missing: { rations: number; waterskins: number; from: number | null };
  tired: { characterId: string; exhaustion: number }[];
};

export type PreviewReply =
  | {
      ok: true;
      day: number;
      members: PreviewMember[];
      needs?: NeedsPreview;
      /** Absent for a profile with no rules for it. */
      sleep?: SleepPreview;
      journey?: JourneyPreview;
    }
  | { ok: false; error: RestError };

/** Null when the table does not count it. */
const dayOf = (
  table: Table,
  chosen: readonly Readable[],
  surroundings: Surroundings,
): DayCost | null => {
  const needs = counting(table);
  return needs === null
    ? null
    : needs.rules.dayCost(dinersOf(needs.rules, chosen, needs.wear), surroundings);
};

function needsPreviewOf(
  table: Table,
  chosen: readonly Readable[],
  surroundings: Surroundings,
  kind: 'long' | 'sleepless',
): NeedsPreview | undefined {
  const { policy, needs } = table;
  if (needs === null) return undefined;
  if (needs.mode === 'off') return { mode: 'off' };
  const { rules } = needs;
  const day = dayOf(table, chosen, surroundings) as DayCost;
  return {
    mode: 'count',
    foodHere: surroundings.foodHere,
    waterNear: surroundings.waterNear,
    missing: day.missing,
    diners: day.diners.map((diner) => {
      const { sleeper } = chosen.find(({ characterId }) => characterId === diner.id) as Readable;
      return {
        characterId: diner.id,
        food: diner.intake.food,
        water: diner.intake.water,
        rations: diner.taken.map(({ fromId, rations }) => ({ fromId, count: rations })),
        waterskins: diner.waterskins,
        save: diner.save,
        fate: diner.fate,
        exhaustion: {
          passed: wakesWith(policy, rules, kind, sleeper, diner.ifPassed),
          failed: wakesWith(policy, rules, kind, sleeper, diner.ifFailed),
        },
      };
    }),
  };
}

function sleepPreviewOf(
  table: Table,
  chosen: readonly Readable[],
  surroundings: Surroundings,
  kind: 'long' | 'sleepless',
): SleepPreview | undefined {
  const { sleep } = table;
  if (sleep === null) return undefined;
  if (!sleep.on) return { on: false };
  const { rules } = sleep;
  const sleepRules = kind === 'sleepless' ? rules : null;
  const day = dayOf(table, chosen, surroundings);
  return {
    on: true,
    diners: chosen.map(({ characterId, sleeper }, index) => ({
      characterId,
      save: sleepRules === null ? null : rules.sleeplessSave(sleep.nights.get(characterId) ?? 0),
      fate: fateOfNight(sleepRules, day?.diners[index] ?? null, sleeper.exhaustion),
    })),
  };
}

function journeyOf(table: Table, asked: number, { nights, risk, rested, costs, takes }: Travel) {
  const rationItem = table.needs?.rules.rationItemId;
  const lacking = costs.findIndex(({ missing }) => missing.rations + missing.waterskins > 0);
  const sum = (of: 'rations' | 'waterskins') =>
    costs.reduce((total, { missing }) => total + missing[of], 0);
  return {
    asked,
    days: nights,
    stop: risk === null ? null : { day: table.day + risk.night, characterIds: risk.characterIds },
    rations: [...takes].map(([fromId, items]) => ({
      fromId,
      count: items[rationItem as string] as number,
    })),
    missing: {
      rations: sum('rations'),
      waterskins: sum('waterskins'),
      from: lacking < 0 ? null : table.day + lacking,
    },
    tired: rested
      .filter(({ after }) => after.exhaustion > 0)
      .map(({ member, after }) => ({
        characterId: member.characterId,
        exhaustion: after.exhaustion,
      })),
  } satisfies JourneyPreview;
}

function previewOf(
  policy: RestPolicy,
  chosen: readonly Member[],
  finals: ReadonlyMap<string, Readable['sleeper']>,
) {
  return (member: Member): PreviewMember => {
    const base = { characterId: member.characterId, name: member.name, kind: member.kind };
    const picked = chosen.includes(member);
    if (member.sleeper === null) {
      return {
        ...base,
        chosen: picked,
        hitPoints: null,
        temporaryHitPoints: null,
        exhaustion: null,
        dice: null,
        short: { starts: false, dice: [] },
      };
    }
    const before = member.sleeper;
    const after = finals.get(member.characterId) ?? policy.afterLongRest(before, null);
    return {
      ...base,
      chosen: picked,
      hitPoints: { from: before.hitPoints, to: after.hitPoints, max: before.maxHitPoints },
      temporaryHitPoints: { from: before.temporaryHitPoints, to: after.temporaryHitPoints },
      exhaustion: { from: before.exhaustion, to: after.exhaustion },
      dice: policy.longRestRoll(before),
      short: { starts: policy.shortRestStarts(before.status), dice: diceOf(policy, before) },
    };
  };
}

/** The same plan the rest makes, with nothing rolled (every save passes) or written. */
export function createPreviewHandler(deps: TableDeps) {
  return async (userId: string, body: unknown): Promise<PreviewReply> => {
    const request: PreviewBody | null = parsePreviewBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const refusal = await refusalOf(deps.roles, request.campaignId, userId);
    if (refusal) return { ok: false, error: refusal };
    const read = await readIdleTable(deps, request.campaignId);
    if (!read.ok) return read;
    const { table } = read;
    const chosen = restersOf(table.members, request.characterIds, takesPart);
    if (chosen === null) return { ok: false, error: 'invalid_target' };
    const kind = request.kind === 'sleepless' ? 'sleepless' : 'long';
    const needs = needsPreviewOf(table, chosen, request.surroundings, kind);
    const sleep = sleepPreviewOf(table, chosen, request.surroundings, kind);
    // Nothing is rolled in a preview, so it cannot fail.
    const travel =
      request.kind === 'short'
        ? null
        : (
            (await travelOf({
              policy: table.policy,
              needs: counting(table),
              sleep: sleeping(table),
              members: chosen,
              surroundings: request.surroundings,
              trip: { kind, nights: request.days },
              confirmDeaths: false,
              rolls: unrolled,
            })) as { ok: true; travel: Travel }
          ).travel;
    const finals = new Map(
      (travel?.rested ?? []).map(({ member, after }) => [member.characterId, after]),
    );
    return {
      ok: true,
      day: table.day,
      members: table.members.map(previewOf(table.policy, chosen, finals)),
      ...(needs === undefined ? {} : { needs }),
      ...(sleep === undefined ? {} : { sleep }),
      // A journey is never short, so it was travelled.
      ...(request.days === 1 ? {} : { journey: journeyOf(table, request.days, travel as Travel) }),
    };
  };
}
