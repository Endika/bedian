import type {
  CampaignMembership,
  InsertResult,
  RollRow,
  RollStore,
} from '../../src/server/dice/ports';

export type FakeRollStore = RollStore &
  CampaignMembership & {
    rows: RollRow[];
    addMember(campaignId: string, userId: string): void;
    /** A new minute begins: the per-person counters start again. */
    nextMinute(): void;
  };

type Options = { perMinute?: number; perCampaign?: number };

const FIRST_TICK = Date.parse('2026-12-14T10:00:00.000Z');

/**
 * An in-memory store with the semantics of the `rolls` table: ids and dates come from the store,
 * a request key is unique per campaign and the two limits refuse the insert.
 */
export function createFakeRollStore(options: Options = {}): FakeRollStore {
  const perMinute = options.perMinute ?? 60;
  const perCampaign = options.perCampaign ?? 50_000;
  const rows: RollRow[] = [];
  const members = new Set<string>();
  const thisMinute = new Map<string, number>();

  return {
    rows,
    addMember: (campaignId, userId) => members.add(`${campaignId}:${userId}`),
    nextMinute: () => thisMinute.clear(),
    isMember: async (campaignId, userId) => members.has(`${campaignId}:${userId}`),
    findByKey: async (campaignId, requestKey) =>
      rows.find((row) => row.campaign_id === campaignId && row.request_key === requestKey) ?? null,
    async insert(roll): Promise<InsertResult> {
      const key = (row: { campaign_id: string; request_key: string }) =>
        `${row.campaign_id}:${row.request_key}`;
      if (rows.some((row) => key(row) === key(roll))) return { ok: false, error: 'duplicate' };
      if ((thisMinute.get(roll.actor_id) ?? 0) >= perMinute) {
        return { ok: false, error: 'rate_limited' };
      }
      if (rows.filter((row) => row.campaign_id === roll.campaign_id).length >= perCampaign) {
        return { ok: false, error: 'campaign_full' };
      }
      thisMinute.set(roll.actor_id, (thisMinute.get(roll.actor_id) ?? 0) + 1);
      const n = rows.length;
      const saved: RollRow = {
        ...roll,
        id: `00000000-0000-4000-8000-${String(n + 1).padStart(12, '0')}`,
        created_at: new Date(FIRST_TICK + 1000 * n).toISOString(),
      };
      rows.push(saved);
      return { ok: true, roll: saved };
    },
  };
}
