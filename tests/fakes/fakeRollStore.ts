import type {
  CampaignMembership,
  CampaignRole,
  CampaignSettings,
  InsertResult,
  NewHiddenRoll,
  NewRoll,
  RevealResult,
  RevealStore,
  RollRow,
  RollSecretRow,
  RollSecrets,
  RollStore,
} from '../../src/server/dice/ports';

export type FakeRollStore = RollStore &
  CampaignMembership &
  CampaignSettings &
  RevealStore &
  RollSecrets & {
    rows: RollRow[];
    secrets: RollSecretRow[];
    /** The gm's switch for physical dice, off until it is turned on, as in the table. */
    setPhysicalDice(campaignId: string, allowed: boolean): void;
    addMember(campaignId: string, userId: string, role?: CampaignRole): void;
    /** A new minute begins: the per-person counters start again. */
    nextMinute(): void;
  };

type Options = { perMinute?: number; perCampaign?: number };

const FIRST_TICK = Date.parse('2026-12-14T10:00:00.000Z');

/**
 * An in-memory store with the semantics of the `rolls` table: ids and dates come from the store,
 * a request key is unique per campaign, the two limits refuse the insert, and a hidden roll and its
 * secret are stored together. Revealing follows `reveal_roll`: gm rolls only, by a gm of the campaign.
 */
export function createFakeRollStore(options: Options = {}): FakeRollStore {
  const perMinute = options.perMinute ?? 60;
  const perCampaign = options.perCampaign ?? 50_000;
  const rows: RollRow[] = [];
  const secrets: RollSecretRow[] = [];
  const members = new Map<string, CampaignRole>();
  const thisMinute = new Map<string, number>();
  const physical = new Set<string>();

  const commit = (roll: NewRoll & { id?: string }): InsertResult => {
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
      id: roll.id ?? `00000000-0000-4000-8000-${String(n + 1).padStart(12, '0')}`,
      created_at: new Date(FIRST_TICK + 1000 * n).toISOString(),
    };
    rows.push(saved);
    return { ok: true, roll: saved };
  };

  return {
    rows,
    secrets,
    addMember: (campaignId, userId, role = 'player') =>
      members.set(`${campaignId}:${userId}`, role),
    nextMinute: () => thisMinute.clear(),
    setPhysicalDice: (campaignId, allowed) =>
      allowed ? physical.add(campaignId) : physical.delete(campaignId),
    allowsPhysicalDice: async (campaignId) => physical.has(campaignId),
    roleOf: async (campaignId, userId) => members.get(`${campaignId}:${userId}`) ?? null,
    findByKey: async (campaignId, requestKey) =>
      rows.find((row) => row.campaign_id === campaignId && row.request_key === requestKey) ?? null,
    insert: async (roll) => commit(roll),
    async insertHidden(roll: NewHiddenRoll, secret: RollSecretRow): Promise<InsertResult> {
      const saved = commit(roll);
      if (saved.ok) secrets.push(secret);
      return saved;
    },
    secretOf: async (rollId) => secrets.find((item) => item.roll_id === rollId) ?? null,
    async reveal(rollId, userId): Promise<RevealResult> {
      const index = rows.findIndex((row) => row.id === rollId);
      const found = rows[index];
      if (!found) return { ok: false, error: 'forbidden' };
      if (found.visibility !== 'gm' || members.get(`${found.campaign_id}:${userId}`) !== 'gm') {
        return { ok: false, error: 'forbidden' };
      }
      const secret = secrets.find((item) => item.roll_id === found.id);
      if (found.salt !== null || !secret) return { ok: true, roll: found };
      const revealed: RollRow = {
        ...found,
        outcome: secret.outcome,
        total: secret.total,
        success: secret.success,
        salt: secret.salt,
      };
      rows[index] = revealed;
      return { ok: true, roll: revealed };
    },
  };
}
