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

/** What changes for one of the characters of the table, as the game master is told it before confirming. */
export type PreviewMember = {
  characterId: string;
  name: string;
  /** `unreadable` is a sheet the table cannot read: nothing can be done for it. */
  kind: LongRestKind | 'unreadable';
  /** Whether the rest is for them: those that can take part are, unless the request names others. */
  chosen: boolean;
  /** Null for a sheet that cannot be read. */
  hitPoints: { from: number; to: number; max: number } | null;
  temporaryHitPoints: { from: number; to: number } | null;
  exhaustion: { from: number; to: number } | null;
  /** The dice that are rolled for them when the rest is made, or null when none are. */
  dice: string | null;
  /** What a short rest is for them: whether they can start one, and the hit dice they could spend in it. */
  short: { starts: boolean; dice: DiceCount[] };
};

/** What a journey of several days comes to for the group, as the game master is told it before confirming. */
export type JourneyPreview = {
  /** The days it was asked to close. */
  asked: number;
  /** The days it closes: fewer than asked when it stops before a night in which somebody could die. */
  days: number;
  /** The day the group stops on, and who could die in the night it does not close; null when it does not stop. */
  stop: { day: number; characterIds: readonly string[] } | null;
  /** The rations that go over the days, by whose they are. */
  rations: { fromId: string; count: number }[];
  /** What the group lacks over the days, and the first day it does; `from` is null when it never does. */
  missing: { rations: number; waterskins: number; from: number | null };
  /** Who arrives with exhaustion, and how much. */
  tired: { characterId: string; exhaustion: number }[];
};

export type PreviewReply =
  | {
      ok: true;
      day: number;
      members: PreviewMember[];
      needs?: NeedsPreview;
      /** What the nights without a long rest ask of the group; nothing for a profile that has no rules for it. */
      sleep?: SleepPreview;
      /** Only for a journey of more than one day. */
      journey?: JourneyPreview;
    }
  | { ok: false; error: RestError };

/** What the day of food and water costs those who rest, or null when the table does not count it. */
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

/** What the day costs those who rest, told to the game master before it is made; nothing when the table does not count it. */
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

/** What the first night asks of those who rest at a table that asks a save for the nights without a long rest. */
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

/**
 * What a rest or a journey would do for each character of the table, for the game master who is about to make it.
 * It is the plan the rest makes, with nothing rolled and nothing written: every save passes in it.
 */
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
