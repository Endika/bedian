import {
  CAMPAIGN_LIMIT,
  type Campaign,
  type CampaignAccess,
  type CampaignRole,
  type CampaignSettings,
  type CampaignStoreError,
  type CampaignSummary,
  type ExportedCampaign,
} from '../../src/application/campaign/CampaignAccess';
import { checkCampaignTitle } from '../../src/domain/campaign/campaignTitle';
import {
  DEFAULT_TABLE_SETTINGS,
  normalizeLimits,
  type TableSettings,
  validateTableSettings,
} from '../../src/domain/campaign/tableSettings';

type Row = Campaign & {
  ownerId: string;
  members: Map<string, CampaignRole>;
  allowPhysicalDice: boolean;
  table: TableSettings;
};

type FakeCampaignsOptions = { limit?: number; failWith?: CampaignStoreError };

export type FakeCampaignStore = {
  /** A campaign owned by `ownerId` with `userId` as one of its players. */
  withPlayer(ownerId: string, userId: string): string;
  /** The access as one person sees it: the campaigns they do not belong to are invisible. */
  as(userId: string): CampaignAccess;
  /** A plain campaign created by `ownerId`, who becomes its gm, as the table's trigger does. */
  seedCampaign(ownerId: string, title: string): string;
  addPlayer(campaignId: string, userId: string): void;
  /** What the person is at the campaign, or undefined when they do not belong to it. */
  roleOf(campaignId: string, userId: string): CampaignRole | undefined;
  /** Takes a person out of a campaign unless they run it, as freeing a seat does. */
  dropMember(campaignId: string, userId: string): void;
  profileOf(campaignId: string): string | undefined;
  calls: string[];
};

const PROFILE_ID = /^[a-z0-9][a-z0-9.-]{0,63}$/;
const SANDBOX_TITLE = 'Mesa de pruebas';
const FIRST_TICK = Date.parse('2026-12-13T10:00:00.000Z');

/**
 * An in-memory store with the semantics of the tables behind the Supabase adapter: campaigns are
 * visible to their members, each owner has a limit, the owner is made gm on creation and there is
 * one sandbox per owner.
 */
export function createFakeCampaignStore(options: FakeCampaignsOptions = {}): FakeCampaignStore {
  const limit = options.limit ?? CAMPAIGN_LIMIT;
  const failure = options.failWith ? ({ ok: false, error: options.failWith } as const) : null;
  const rows = new Map<string, Row>();
  const calls: string[] = [];
  let tick = 0;

  const insert = (ownerId: string, title: string, profileId: string, kind: Campaign['kind']) => {
    const n = tick++;
    const id = `00000000-0000-4000-8000-${String(n + 1).padStart(12, '0')}`;
    const createdAt = new Date(FIRST_TICK + 1000 * n).toISOString();
    rows.set(id, {
      id,
      title,
      profileId,
      kind,
      createdAt,
      ownerId,
      members: new Map([[ownerId, 'gm']]),
      allowPhysicalDice: false,
      table: DEFAULT_TABLE_SETTINGS,
    });
    return rows.get(id) as Row;
  };

  const plain = ({
    ownerId: _o,
    members: _m,
    allowPhysicalDice: _p,
    table: _t,
    ...campaign
  }: Row): Campaign => campaign;

  const settingsOf = (row: Row, role: CampaignRole): CampaignSettings => ({
    ...row.table,
    allowPhysicalDice: row.allowPhysicalDice,
    role,
    gmId: row.ownerId,
  });

  return {
    calls,

    seedCampaign: (ownerId, title) => insert(ownerId, title, 'srd-5.2', 'campaign').id,

    withPlayer(ownerId, userId) {
      const id = insert(ownerId, 'Lost Mine', 'srd-5.2', 'campaign').id;
      (rows.get(id) as Row).members.set(userId, 'player');
      return id;
    },

    addPlayer(campaignId, userId) {
      (rows.get(campaignId) as Row).members.set(userId, 'player');
    },

    roleOf: (campaignId, userId) => rows.get(campaignId)?.members.get(userId),

    dropMember(campaignId, userId) {
      const members = rows.get(campaignId)?.members;
      if (members?.get(userId) === 'player') members.delete(userId);
    },

    profileOf: (campaignId) => rows.get(campaignId)?.profileId,

    as(userId) {
      const mine = () => [...rows.values()].filter((row) => row.ownerId === userId);
      return {
        async create(title) {
          calls.push(`create:${userId}`);
          if (failure) return failure;
          const checked = checkCampaignTitle(title);
          if (!checked.ok) return { ok: false, error: 'invalid' };
          if (mine().length >= limit) return { ok: false, error: 'too_many' };
          return { ok: true, value: plain(insert(userId, checked.title, 'srd-5.2', 'campaign')) };
        },

        async listMine() {
          calls.push(`listMine:${userId}`);
          if (failure) return failure;
          const listed: CampaignSummary[] = [...rows.values()]
            .filter((row) => row.members.has(userId))
            .map((row) => ({
              id: row.id,
              title: row.title,
              kind: row.kind,
              role: row.members.get(userId) as CampaignRole,
              memberCount: row.members.size,
              createdAt: row.createdAt,
              ended: false,
            }))
            .sort(
              (a, b) =>
                Number(b.kind === 'sandbox') - Number(a.kind === 'sandbox') ||
                b.createdAt.localeCompare(a.createdAt),
            );
          return { ok: true, value: listed };
        },

        async ensureSandbox(profileId) {
          calls.push(`ensureSandbox:${userId}`);
          if (failure) return failure;
          const existing = mine().find((row) => row.kind === 'sandbox');
          if (existing) return { ok: true, value: plain(existing) };
          if (mine().length >= limit) return { ok: false, error: 'too_many' };
          if (!PROFILE_ID.test(profileId)) return { ok: false, error: 'invalid' };
          return { ok: true, value: plain(insert(userId, SANDBOX_TITLE, profileId, 'sandbox')) };
        },

        async getSettings(campaignId) {
          calls.push(`getSettings:${userId}`);
          if (failure) return failure;
          const row = rows.get(campaignId);
          const role = row?.members.get(userId);
          if (!row || !role) return { ok: false, error: 'forbidden' };
          return { ok: true, value: settingsOf(row, role) };
        },

        async setPhysicalDice(campaignId, allowed) {
          calls.push(`setPhysicalDice:${userId}`);
          if (failure) return failure;
          const row = rows.get(campaignId);
          if (row?.members.get(userId) !== 'gm') return { ok: false, error: 'forbidden' };
          row.allowPhysicalDice = allowed;
          return { ok: true, value: settingsOf(row, 'gm') };
        },

        async setTableSettings(campaignId, settings) {
          calls.push(`setTableSettings:${userId}`);
          if (failure) return failure;
          const row = rows.get(campaignId);
          if (row?.members.get(userId) !== 'gm') return { ok: false, error: 'forbidden' };
          const normalized = {
            ...settings,
            lines: normalizeLimits(settings.lines),
            veils: normalizeLimits(settings.veils),
          };
          if (validateTableSettings(normalized).length > 0) return { ok: false, error: 'invalid' };
          row.table = normalized;
          return { ok: true, value: settingsOf(row, 'gm') };
        },

        async deleteCampaign(campaignId) {
          calls.push(`deleteCampaign:${userId}`);
          if (failure) return failure;
          if (rows.get(campaignId)?.ownerId !== userId) return { ok: false, error: 'forbidden' };
          rows.delete(campaignId);
          return { ok: true, value: null };
        },

        async leaveCampaign(campaignId) {
          calls.push(`leaveCampaign:${userId}`);
          if (failure) return failure;
          const members = rows.get(campaignId)?.members;
          if (members?.get(userId) !== 'player') return { ok: false, error: 'forbidden' };
          members.delete(userId);
          return { ok: true, value: null };
        },

        async exportAll() {
          calls.push(`exportAll:${userId}`);
          if (failure) return failure;
          const exported: ExportedCampaign[] = [...rows.values()].flatMap((row) => {
            const role = row.members.get(userId);
            return role
              ? [
                  {
                    ...plain(row),
                    ...row.table,
                    role,
                    memberCount: row.members.size,
                    ownedByYou: row.ownerId === userId,
                  },
                ]
              : [];
          });
          return { ok: true, value: exported };
        },
      };
    },
  };
}
