// Generated from src/server/rest/restHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Sha256 } from '../../domain/dice/commitment.ts';
import type {
  DayCost,
  Diner,
  DinerCost,
  NeedSave,
  NeedsPolicy,
  NeedsRules,
  Surroundings,
} from '../../domain/mechanics/NeedsPolicy.ts';
import type { LongRestKind, RestPolicy } from '../../domain/mechanics/RestPolicy.ts';
import type { CampaignRoles } from '../board/ports.ts';
import { attackSpec } from '../combat/attackDice.ts';
import type { CombatRoller, CombatRollFailure } from '../combat/combatRoller.ts';
import { idsFromKey, uuidFromKey } from '../combat/uuidFromKey.ts';
import {
  dayEnded,
  deadly,
  died,
  dinersOf,
  type NeedsPreview,
  type NeedsView,
  NO_WEAR,
  needsBody,
  needsViewOf,
  type Settled,
  settle,
  slept,
  takesOf,
  wakesWith,
} from './needsPlan.ts';
import type { NeedsMode, NeedsWear, RestBoard, RestCampaign, RestEvent, RestStore } from './ports.ts';
import {
  type ApplyBody,
  type PreviewBody,
  parseApplyBody,
  parseNeedsBody,
  parsePreviewBody,
  parseSpendBody,
  parseViewBody,
} from './restBody.ts';
import {
  blockers,
  charactersOn,
  type DiceCount,
  diceOf,
  dieToSpend,
  type Member,
  membersOf,
  namedLines,
  playedBy,
  type Readable,
  type Rested,
  restedLines,
  restersOf,
  spentCount,
  spentLine,
  startsShort,
  takesPart,
  writesOf,
} from './restPlan.ts';

export type RestError =
  | 'invalid_request'
  | 'campaign_not_found'
  | 'forbidden'
  | 'unavailable'
  | 'combat_running'
  | 'invalid_target'
  | 'nobody_to_rest'
  | 'someone_is_dying'
  | 'day_moved'
  | 'would_die'
  | 'no_short_rest'
  | 'cannot_spend'
  | CombatRollFailure;

export type RestDeps = {
  roles: CampaignRoles;
  store: RestStore;
  /** How a rule profile lets a creature rest, or null for a profile this server does not know. */
  restFor(profileId: string): RestPolicy | null;
  /** How a rule profile makes hunger and thirst tell, or null for a profile this server does not know. */
  needsFor(profileId: string): NeedsPolicy | null;
};

export type ApplyDeps = RestDeps & {
  roller: CombatRoller;
  sha256: Sha256;
};

/** What a person sees of the hit dice of a character they play, or of any when they run the table. */
export type ShortView = {
  characterId: string;
  hitPoints: { current: number; max: number };
  /** One for each size of die; `roll` is what spending one rolls, or null when it cannot be spent now. */
  dice: (DiceCount & { roll: string | null })[];
  /** Whether the character is in the short rest that is open, and so may spend them. */
  open: boolean;
  /** What it carries to eat and drink and what hunger and thirst hold of it, when the table counts them. */
  needs?: NeedsView;
};

export type ViewReply =
  | { ok: true; day: number; short?: ShortView }
  | { ok: false; error: RestError };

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

export type PreviewReply =
  | { ok: true; day: number; members: PreviewMember[]; needs?: NeedsPreview }
  | { ok: false; error: RestError };

export type ApplyReply =
  | { ok: true; day: number; replayed?: true }
  | { ok: false; error: RestError };

export type NeedsReply = { ok: true; mode: NeedsMode } | { ok: false; error: RestError };

export type SpendReply =
  | { ok: true; healed?: number; replayed?: true }
  | { ok: false; error: RestError };

type Known = { campaign: RestCampaign; policy: RestPolicy; rules: NeedsPolicy | null };

/** Whether the table counts food and water under the rules it plays by, and what its characters have of them. */
type TableNeeds = { rules: NeedsPolicy; mode: NeedsMode; wear: ReadonlyMap<string, NeedsWear> };

type Table = Known & {
  day: number;
  boards: readonly RestBoard[];
  members: Member[];
  /** Null for a profile that has no rules for them. */
  needs: TableNeeds | null;
};

/** Why the person may not run the table, or null when they do: a person who is not at it does not know it is there. */
async function refusalOf(
  roles: CampaignRoles,
  campaignId: string,
  userId: string,
): Promise<'campaign_not_found' | 'forbidden' | null> {
  const role = await roles.roleOf(campaignId, userId);
  if (role === null) return 'campaign_not_found';
  return role === 'gm' ? null : 'forbidden';
}

/** The campaign and how its profile lets creatures rest, or null for one this server does not know. */
async function knownOf(
  { store, restFor, needsFor }: Pick<RestDeps, 'store' | 'restFor' | 'needsFor'>,
  campaignId: string,
): Promise<Known | null> {
  const campaign = await store.campaignOf(campaignId);
  const policy = campaign && restFor(campaign.profileId);
  return campaign && policy ? { campaign, policy, rules: needsFor(campaign.profileId) } : null;
}

/** Whether the table counts food and water and, when it does, what hunger and thirst hold of its characters. */
async function needsOf(
  store: RestStore,
  campaignId: string,
  rules: NeedsPolicy,
  characterIds: readonly string[],
): Promise<TableNeeds> {
  const mode = await store.needsMode(campaignId);
  return { rules, mode, wear: mode === 'count' ? await store.wear(characterIds) : new Map() };
}

/** The table as it is now: the day, the boards and who is at it. */
async function readTable(store: RestStore, campaignId: string, known: Known): Promise<Table> {
  const { campaign, policy, rules } = known;
  const day = await store.day(campaignId);
  const boards = await store.boards(campaignId);
  const characterIds = charactersOn(boards);
  const sheets = await store.sheets(campaign.profileId, characterIds);
  const spent = await store.spent(characterIds);
  return {
    ...known,
    day,
    boards,
    members: membersOf(policy, boards, sheets, spent),
    needs: rules === null ? null : await needsOf(store, campaignId, rules, characterIds),
  };
}

/** A creature's day of food and water, and the rules it was made under. */
type Night = { day: Settled; rules: NeedsRules };

/** The table's rules of food and water when it counts them, or null. */
const counting = ({ needs }: Table): TableNeeds | null => (needs?.mode === 'count' ? needs : null);

/** The table as it is now when it is at rest. A combat on says so before anything else. */
async function readIdleTable(
  deps: Pick<RestDeps, 'store' | 'restFor' | 'needsFor'>,
  campaignId: string,
): Promise<{ ok: true; table: Table } | { ok: false; error: 'unavailable' | 'combat_running' }> {
  const known = await knownOf(deps, campaignId);
  if (!known) return { ok: false, error: 'unavailable' };
  if (await deps.store.combatRunning(campaignId)) return { ok: false, error: 'combat_running' };
  return { ok: true, table: await readTable(deps.store, campaignId, known) };
}

/** What a person is told of the hit dice of one character, or nothing when they may not know them. */
function shortViewOf(
  { policy, members, needs }: Table,
  window: readonly string[],
  characterId: string,
  mayRead: (member: Member) => boolean,
): ShortView | undefined {
  const member = members.find((found) => found.characterId === characterId);
  if (!member || member.sleeper === null || !mayRead(member)) return undefined;
  const { sleeper } = member;
  return {
    characterId,
    hitPoints: { current: sleeper.hitPoints, max: sleeper.maxHitPoints },
    dice: diceOf(policy, sleeper).map((count) => ({
      ...count,
      roll: policy.hitDieRoll(sleeper, count.sides),
    })),
    open: window.includes(characterId),
    ...(needs?.mode === 'count'
      ? { needs: needsViewOf(needs.rules, member.sheet, needs.wear.get(characterId)) }
      : {}),
  };
}

/**
 * What the day of the table is, for anyone at it; and, when it asks about a character, the hit dice of it for the
 * person who plays it or runs the table.
 */
export function createViewHandler(
  deps: Pick<RestDeps, 'roles' | 'store' | 'restFor' | 'needsFor'>,
) {
  const { roles, store } = deps;
  return async (userId: string, body: unknown): Promise<ViewReply> => {
    const request = parseViewBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const role = await roles.roleOf(request.campaignId, userId);
    if (role === null) return { ok: false, error: 'campaign_not_found' };
    const { campaignId, characterId } = request;
    const dayOnly = async (): Promise<ViewReply> => ({
      ok: true,
      day: await store.day(campaignId),
    });
    if (characterId === null) return dayOnly();
    const known = await knownOf(deps, campaignId);
    if (known === null) return dayOnly();
    const table = await readTable(store, campaignId, known);
    const short = shortViewOf(
      table,
      await store.window(campaignId),
      characterId,
      (member) => role === 'gm' || playedBy(member, userId),
    );
    return { ok: true, day: table.day, ...(short ? { short } : {}) };
  };
}

/** What the day costs those who rest, told to the game master before it is made; nothing when the table does not count it. */
function needsPreviewOf(
  { policy, needs }: Table,
  chosen: readonly Readable[],
  surroundings: Surroundings,
): NeedsPreview | undefined {
  if (needs === null) return undefined;
  if (needs.mode === 'off') return { mode: 'off' };
  const { rules } = needs;
  const day = rules.dayCost(dinersOf(rules, chosen, needs.wear), surroundings);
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
          passed: wakesWith(policy, rules, sleeper, diner.ifPassed),
          failed: wakesWith(policy, rules, sleeper, diner.ifFailed),
        },
      };
    }),
  };
}

function previewOf(policy: RestPolicy, chosen: readonly Member[], night: NeedsPreview | undefined) {
  const wakes = new Map(
    night?.mode === 'count'
      ? night.diners.map(({ characterId, exhaustion }) => [characterId, exhaustion.passed])
      : [],
  );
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
    const after = policy.afterLongRest(before, null);
    return {
      ...base,
      chosen: picked,
      hitPoints: { from: before.hitPoints, to: after.hitPoints, max: before.maxHitPoints },
      temporaryHitPoints: { from: before.temporaryHitPoints, to: after.temporaryHitPoints },
      exhaustion: {
        from: before.exhaustion,
        to: wakes.get(member.characterId) ?? after.exhaustion,
      },
      dice: policy.longRestRoll(before),
      short: { starts: policy.shortRestStarts(before.status), dice: diceOf(policy, before) },
    };
  };
}

/**
 * What a rest would do for each character of the table, for the game master who is about to make it. It is the
 * plan the rest makes, with nothing rolled and nothing written.
 */
export function createPreviewHandler(deps: RestDeps) {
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
    const needs = needsPreviewOf(table, chosen, request.surroundings);
    return {
      ok: true,
      day: table.day,
      members: table.members.map(previewOf(table.policy, chosen, needs)),
      ...(needs === undefined ? {} : { needs }),
    };
  };
}

/** The attempts a rest is made again from the start because a board or a sheet moved while it was worked out. */
const ATTEMPTS = 2;

/** How a rest went: it was made, it had been made, it was refused, or, as null, it must be made again from the start. */
type Made =
  | { made: 'done'; day: number }
  | { made: 'replayed' }
  | { made: 'refused'; error: RestError }
  | null;

const refusedBy = (reason: 'replayed' | 'combat_running' | 'day_moved' | 'stale'): Made => {
  if (reason === 'replayed') return { made: 'replayed' };
  return reason === 'stale' ? null : { made: 'refused', error: reason };
};

/**
 * Rests the table: a long rest that nothing interrupts ends the day, and the others do not move it and leave open
 * who may spend hit dice. `requestKey` names the rest, so asking again with it changes nothing; and if something
 * moved meanwhile it is made again from the start with the same keys, so the same dice. `day` is the day the person
 * saw: if the table is on another one, nobody rests twice.
 */
export function createApplyHandler(deps: ApplyDeps) {
  const { roles, store, roller, sha256 } = deps;
  const spend = createSpendHandler(deps);

  /**
   * The characters that an AI plays spend their hit dice by rule in the short rest that is open, through the same use
   * case as a person, which refuses whoever the window does not name. They spend while they miss at least the average of
   * a die. Each die is spent under a key made of the key of the rest, the character and the dice it has spent so far, so
   * doing it all again meets the dice already spent and goes on with the next.
   */
  const spendForCompanions = async (
    campaignId: string,
    userId: string,
    lineKey: string,
  ): Promise<void> => {
    const players = await store.companions(campaignId);
    const known = players.length === 0 ? null : await knownOf(deps, campaignId);
    if (!known) return;
    const { members } = await readTable(store, campaignId, known);
    for (const characterId of players) {
      let sleeper = members.find((member) => member.characterId === characterId)?.sleeper ?? null;
      while (sleeper !== null) {
        // With none to spend it asks for a die of no sides, which the use case refuses.
        const sides = dieToSpend(known.policy, sleeper) ?? 0;
        const reply = await spend(userId, {
          campaignId,
          characterId,
          sides,
          requestKey: await uuidFromKey(
            sha256,
            `${lineKey}:${characterId}:${spentCount(sleeper)}`,
            0,
          ),
        });
        const healed = reply.ok ? reply.healed : undefined;
        sleeper = healed === undefined ? null : known.policy.afterHitDie(sleeper, sides, healed);
      }
    }
  };

  /** The roll of a saving throw the day asks of somebody, under a key of its own, or the total it rolled. */
  const saveRolled = async (
    { requestKey, campaignId }: ApplyBody,
    campaign: RestCampaign,
    rules: NeedsRules,
    member: Readable,
    diner: Diner,
    save: NeedSave,
  ): Promise<{ ok: true; total: number } | { ok: false; error: CombatRollFailure }> => {
    const bonus = member.sheet.saveBonuses[save.abilityId] ?? 0;
    const rolled = await roller({
      campaignId,
      rollerId: campaign.ownerId,
      requestKey: await idsFromKey(sha256, `${requestKey}:${member.characterId}:need`)(),
      spec: attackSpec('normal', rules.saveModifier(diner.state, bonus)),
      purpose: 'Salvación contra el hambre',
      visibility: 'public',
    });
    return rolled.ok ? { ok: true, total: rolled.roll.total } : rolled;
  };

  /** The member after the rest, with the dice the policy asks for rolled under a key of their own. */
  const rest = async (
    { campaignId, requestKey }: ApplyBody,
    { campaign, policy }: Table,
    member: Readable,
    night: Night | null,
  ): Promise<{ ok: true; rested: Rested } | { ok: false; error: CombatRollFailure }> => {
    const settled = night === null ? {} : { day: night.day };
    if (night?.day.dies) {
      return {
        ok: true,
        rested: { member, after: died(member.sleeper, night.day.state), ...settled },
      };
    }
    const start = night === null ? member.sleeper : dayEnded(member.sleeper, night.day.state);
    const spec = policy.longRestRoll(start);
    let total: number | null = null;
    if (spec !== null) {
      const rolled = await roller({
        campaignId,
        rollerId: campaign.ownerId,
        requestKey: await idsFromKey(sha256, `${requestKey}:${member.characterId}`)(),
        spec,
        purpose: 'Descanso largo',
        visibility: 'public',
      });
      if (!rolled.ok) return rolled;
      total = rolled.roll.total;
    }
    const after = policy.afterLongRest(start, total);
    return {
      ok: true,
      rested: {
        member,
        after: night === null ? after : slept(night.rules, night.day.state, after),
        ...settled,
      },
    };
  };

  const eventOf = (userId: string, body: RestEvent['body']): RestEvent => ({
    actor: { kind: 'person', userId },
    visibility: 'all',
    body,
  });

  /** How the day ends for each of those who rest, when the table counts food and water: what it costs and the saves. */
  const endOfDay = async (
    request: ApplyBody,
    table: Table,
    { rules, wear }: TableNeeds,
    chosen: readonly Readable[],
  ): Promise<
    | { ok: true; nights: Night[]; cost: DayCost; takes: ReturnType<typeof takesOf> }
    | { ok: false; error: 'would_die' | CombatRollFailure }
  > => {
    const diners = dinersOf(rules, chosen, wear);
    const cost = rules.dayCost(diners, request.surroundings);
    if (deadly(cost) && !request.confirmDeaths) return { ok: false, error: 'would_die' };
    const nights: Night[] = [];
    for (const [index, member] of chosen.entries()) {
      const each = cost.diners[index] as DinerCost;
      let total: number | null = null;
      if (each.save !== null) {
        const rolled = await saveRolled(
          request,
          table.campaign,
          rules,
          member,
          diners[index] as Diner,
          each.save,
        );
        if (!rolled.ok) return rolled;
        total = rolled.total;
      }
      const before = wear.get(member.characterId) ?? NO_WEAR;
      nights.push({
        day: settle(rules, each, before, request.surroundings.waterNear, total),
        rules,
      });
    }
    return { ok: true, nights, cost, takes: takesOf(rules, cost) };
  };

  /** The long rest that ends the day, for the characters that can take it. */
  const endDay = async (
    request: ApplyBody,
    table: Table,
    chosen: readonly Readable[],
    userId: string,
    lineKey: string,
  ): Promise<Made> => {
    if (blockers(chosen).length > 0) return { made: 'refused', error: 'someone_is_dying' };
    const needs = counting(table);
    const counted = needs === null ? null : await endOfDay(request, table, needs, chosen);
    if (counted !== null && !counted.ok) return { made: 'refused', error: counted.error };
    const rested: Rested[] = [];
    for (const [index, member] of chosen.entries()) {
      const done = await rest(request, table, member, counted?.nights[index] ?? null);
      if (!done.ok) return { made: 'refused', error: done.error };
      rested.push(done.rested);
    }
    const applied = await store.apply({
      campaignId: request.campaignId,
      requestKey: lineKey,
      day: table.day,
      ...writesOf(table.boards, rested, counted?.takes ?? new Map()),
      event: eventOf(userId, {
        what: 'long',
        day: table.day,
        who: restedLines(rested),
        ...(counted === null ? {} : { needs: needsBody(counted.cost, request.surroundings) }),
      }),
    });
    return applied.applied ? { made: 'done', day: applied.day } : refusedBy(applied.reason);
  };

  /** A short rest, or a long one that was interrupted: the day stays and the characters may spend hit dice. */
  const openShort = async (
    request: ApplyBody,
    table: Table,
    chosen: readonly Readable[],
    userId: string,
    lineKey: string,
  ): Promise<Made> => {
    const nothing = request.kind === 'short' && request.interrupted;
    const opened = await store.openShort({
      campaignId: request.campaignId,
      requestKey: lineKey,
      day: table.day,
      window: nothing ? [] : chosen.map(({ characterId }) => characterId),
      event: eventOf(userId, {
        what: request.kind,
        day: table.day,
        who: namedLines(chosen),
        ...(request.interrupted ? { interrupted: true as const } : {}),
      }),
    });
    return opened.applied ? { made: 'done', day: table.day } : refusedBy(opened.reason);
  };

  return async (userId: string, body: unknown): Promise<ApplyReply> => {
    const request = parseApplyBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const refusal = await refusalOf(roles, request.campaignId, userId);
    if (refusal) return { ok: false, error: refusal };
    const lineKey = await idsFromKey(sha256, request.requestKey)();
    const full = request.kind === 'long' && !request.interrupted;
    // A short rest that is not interrupted, and a long one that is, open the window of who may spend hit dice.
    const opensWindow = request.kind === 'short' ? !request.interrupted : request.interrupted;
    const finish = async (reply: ApplyReply): Promise<ApplyReply> => {
      if (opensWindow) await spendForCompanions(request.campaignId, userId, lineKey);
      return reply;
    };

    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      if (await store.done(request.campaignId, lineKey)) {
        return finish({ ok: true, day: await store.day(request.campaignId), replayed: true });
      }
      const read = await readIdleTable(deps, request.campaignId);
      if (!read.ok) return read;
      const { table } = read;
      if (table.day !== request.day) return { ok: false, error: 'day_moved' };
      const chosen = restersOf(
        table.members,
        request.characterIds,
        full ? takesPart : startsShort(table.policy),
      );
      if (chosen === null) return { ok: false, error: 'invalid_target' };
      if (chosen.length === 0) return { ok: false, error: 'nobody_to_rest' };

      const made = await (full ? endDay : openShort)(request, table, chosen, userId, lineKey);
      if (made?.made === 'done') return finish({ ok: true, day: made.day });
      if (made?.made === 'refused') return { ok: false, error: made.error };
      if (made?.made === 'replayed') {
        return finish({ ok: true, day: await store.day(request.campaignId), replayed: true });
      }
    }
    return { ok: false, error: 'conflict' };
  };
}

/**
 * Spends one hit die of a character of the short rest that is open, for the person who plays it or the game master.
 * The die is rolled by the server under a key of its own, so asking again with `requestKey` meets the same roll and
 * spends nothing more; and whoever spends at the same time as another, spends: the write adds to the sheet.
 */
export function createSpendHandler(deps: ApplyDeps) {
  const { roles, store, roller, sha256 } = deps;
  return async (userId: string, body: unknown): Promise<SpendReply> => {
    const request = parseSpendBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const { campaignId, characterId, requestKey, sides } = request;
    const role = await roles.roleOf(campaignId, userId);
    if (role === null) return { ok: false, error: 'campaign_not_found' };
    const lineKey = await idsFromKey(sha256, requestKey)();
    if (await store.done(campaignId, lineKey)) return { ok: true, replayed: true };
    const known = await knownOf(deps, campaignId);
    if (!known) return { ok: false, error: 'unavailable' };
    const window = await store.window(campaignId);
    if (window.length === 0) return { ok: false, error: 'no_short_rest' };

    const table = await readTable(store, campaignId, known);
    const member = table.members.find((found) => found.characterId === characterId);
    if (!member || member.sleeper === null) return { ok: false, error: 'invalid_target' };
    if (role !== 'gm' && !playedBy(member, userId)) return { ok: false, error: 'forbidden' };
    if (!window.includes(characterId)) return { ok: false, error: 'invalid_target' };
    const { policy } = known;
    const { sleeper } = member;
    const spec = policy.hitDieRoll(sleeper, sides);
    if (spec === null) return { ok: false, error: 'cannot_spend' };

    const rolled = await roller({
      campaignId,
      rollerId: known.campaign.ownerId,
      requestKey: await idsFromKey(sha256, `${requestKey}:die`)(),
      spec,
      purpose: 'Dado de golpe',
      visibility: 'public',
    });
    if (!rolled.ok) return rolled;
    const after = policy.afterHitDie(sleeper, sides, rolled.roll.total);
    const line = spentLine(member, sides);
    const spent = await store.spend({
      campaignId,
      requestKey: lineKey,
      characterId,
      sides,
      limit: sleeper.hitDice[sides] ?? 0,
      heal: after.hitPoints - sleeper.hitPoints,
      maxHitPoints: sleeper.maxHitPoints,
      event: {
        actor: { kind: 'person', userId },
        visibility: line.visibility,
        body: { what: 'spent', day: table.day, who: line.who },
      },
    });
    if (spent.spent) return { ok: true, healed: spent.healed };
    if (spent.reason === 'replayed') return { ok: true, replayed: true };
    return { ok: false, error: spent.reason === 'closed' ? 'no_short_rest' : 'cannot_spend' };
  };
}

/**
 * Makes a table count the food and the water of its days, which starts every counter at 0, or stop counting them,
 * which lets go of what hunger and thirst held back. Only the game master does, and only under rules that have them.
 */
export function createNeedsHandler(
  deps: Pick<RestDeps, 'roles' | 'store' | 'restFor' | 'needsFor'>,
) {
  return async (userId: string, body: unknown): Promise<NeedsReply> => {
    const request = parseNeedsBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const refusal = await refusalOf(deps.roles, request.campaignId, userId);
    if (refusal) return { ok: false, error: refusal };
    const known = await knownOf(deps, request.campaignId);
    if (known === null || known.rules === null) return { ok: false, error: 'unavailable' };
    await deps.store.setNeeds(request.campaignId, request.mode);
    return { ok: true, mode: request.mode };
  };
}
