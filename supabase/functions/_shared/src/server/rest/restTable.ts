// Generated from src/server/rest/restTable.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Sha256 } from '../../domain/dice/commitment.ts';
import type { NeedsPolicy, NeedsRules } from '../../domain/mechanics/NeedsPolicy.ts';
import type { RestPolicy } from '../../domain/mechanics/RestPolicy.ts';
import type { CampaignRoles } from '../board/ports.ts';
import type { CombatRoller, CombatRollFailure } from '../combat/combatRoller.ts';
import type {
  NeedsMode,
  NeedsWear,
  RestBoard,
  RestCampaign,
  RestRules,
  RestStore,
  RestTableReader,
} from './ports.ts';
import { charactersOn, type Member, membersOf } from './restPlan.ts';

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

/** The rules a table may play by. */
type RulesDeps = {
  /** How a rule profile lets a creature rest, or null for a profile this server does not know. */
  restFor(profileId: string): RestPolicy | null;
  /** How a rule profile makes hunger and thirst tell, or null for a profile this server does not know. */
  needsFor(profileId: string): NeedsPolicy | null;
};

/** What it takes to read a table as a rest sees it, for a person who may. */
export type TableDeps = RulesDeps & {
  roles: CampaignRoles;
  store: RestTableReader & RestRules;
};

export type RestDeps = TableDeps & { store: RestStore };

/** What a rest that rolls dice needs besides. */
export type ApplyDeps = RestDeps & {
  roller: CombatRoller;
  sha256: Sha256;
};

export type Known = { campaign: RestCampaign; policy: RestPolicy; rules: NeedsPolicy | null };

/** Whether the table counts food and water under the rules it plays by, and what its characters have of them. */
export type TableNeeds = {
  rules: NeedsPolicy;
  mode: NeedsMode;
  wear: ReadonlyMap<string, NeedsWear>;
};

/** Whether the table asks a save for each night without a long rest, and how many such nights each character has gone through in a row. */
export type TableSleep = {
  rules: NeedsRules;
  on: boolean;
  nights: ReadonlyMap<string, number>;
};

export type Table = Known & {
  day: number;
  boards: readonly RestBoard[];
  members: Member[];
  /** Null for a profile that has no rules for them. */
  needs: TableNeeds | null;
  /** Null for a profile that has no rules for them. */
  sleep: TableSleep | null;
};

/** Why the person may not run the table, or null when they do: a person who is not at it does not know it is there. */
export async function refusalOf(
  roles: CampaignRoles,
  campaignId: string,
  userId: string,
): Promise<'campaign_not_found' | 'forbidden' | null> {
  const role = await roles.roleOf(campaignId, userId);
  if (role === null) return 'campaign_not_found';
  return role === 'gm' ? null : 'forbidden';
}

/** The campaign and how its profile lets creatures rest, or null for one this server does not know. */
export async function knownOf(
  { store, restFor, needsFor }: RulesDeps & { store: RestTableReader },
  campaignId: string,
): Promise<Known | null> {
  const campaign = await store.campaignOf(campaignId);
  const policy = campaign && restFor(campaign.profileId);
  return campaign && policy ? { campaign, policy, rules: needsFor(campaign.profileId) } : null;
}

/** Whether the table counts food and water and, when it does, what hunger and thirst hold of its characters. */
async function needsOf(
  store: RestRules,
  campaignId: string,
  rules: NeedsPolicy,
  characterIds: readonly string[],
): Promise<TableNeeds> {
  const mode = await store.needsMode(campaignId);
  return { rules, mode, wear: mode === 'count' ? await store.wear(characterIds) : new Map() };
}

/** Whether the table asks a save for its nights without a long rest and, when it does, how many each character has gone through. */
async function sleepOf(
  store: RestRules,
  campaignId: string,
  rules: NeedsRules,
  characterIds: readonly string[],
): Promise<TableSleep> {
  const on = await store.sleepSaves(campaignId);
  return { rules, on, nights: on ? await store.sleepless(characterIds) : new Map() };
}

/** The table as it is now: the day, the boards and who is at it. */
export async function readTable(
  store: RestTableReader & RestRules,
  campaignId: string,
  known: Known,
): Promise<Table> {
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
    sleep: rules === null ? null : await sleepOf(store, campaignId, rules, characterIds),
  };
}

/** The table's rules of food and water when it counts them, or null. */
export const counting = ({ needs }: Table): TableNeeds | null =>
  needs?.mode === 'count' ? needs : null;

/** The table's rules of sleep when it asks a save for its nights without a long rest, or null. */
export const sleeping = ({ sleep }: Table): TableSleep | null => (sleep?.on ? sleep : null);

/** The table as it is now when it is at rest. A combat on says so before anything else. */
export async function readIdleTable(
  deps: TableDeps,
  campaignId: string,
): Promise<{ ok: true; table: Table } | { ok: false; error: 'unavailable' | 'combat_running' }> {
  const known = await knownOf(deps, campaignId);
  if (!known) return { ok: false, error: 'unavailable' };
  if (await deps.store.combatRunning(campaignId)) return { ok: false, error: 'combat_running' };
  return { ok: true, table: await readTable(deps.store, campaignId, known) };
}
