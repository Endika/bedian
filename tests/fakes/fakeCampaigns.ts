import {
  CAMPAIGN_LIMIT,
  type Campaign,
  type CampaignAccess,
  type CampaignRole,
  type CampaignStoreError,
  type ExportedCampaign,
} from '../../src/application/campaign/CampaignAccess';

type Row = Campaign & {
  ownerId: string;
  members: Map<string, CampaignRole>;
  allowPhysicalDice: boolean;
};

type FakeCampaignsOptions = { limit?: number; failWith?: CampaignStoreError };

export type FakeCampaignStore = {
  /** The access as one person sees it: the campaigns they do not belong to are invisible. */
  as(userId: string): CampaignAccess;
  /** A plain campaign created by `ownerId`, who becomes its gm, as the table's trigger does. */
  seedCampaign(ownerId: string, title: string): string;
  addPlayer(campaignId: string, userId: string): void;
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
    });
    return rows.get(id) as Row;
  };

  const plain = ({ ownerId: _o, members: _m, allowPhysicalDice: _p, ...campaign }: Row): Campaign =>
    campaign;

  return {
    calls,

    seedCampaign: (ownerId, title) => insert(ownerId, title, 'srd-5.2', 'campaign').id,

    addPlayer(campaignId, userId) {
      (rows.get(campaignId) as Row).members.set(userId, 'player');
    },

    as(userId) {
      const mine = () => [...rows.values()].filter((row) => row.ownerId === userId);
      return {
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
          if (!row?.members.has(userId)) return { ok: false, error: 'forbidden' };
          return { ok: true, value: { allowPhysicalDice: row.allowPhysicalDice } };
        },

        async setPhysicalDice(campaignId, allowed) {
          calls.push(`setPhysicalDice:${userId}`);
          if (failure) return failure;
          const row = rows.get(campaignId);
          if (row?.members.get(userId) !== 'gm') return { ok: false, error: 'forbidden' };
          row.allowPhysicalDice = allowed;
          return { ok: true, value: { allowPhysicalDice: allowed } };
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
