import type { TurnLine } from '../../src/server/ai/gmPorts';
import type { GmProgress } from '../../src/server/ai/gmProgress';
import type {
  RoundLog,
  RoundLogQuery,
  StepEvent,
  StepFailure,
  TurnClaim,
  TurnPosition,
  TurnStore,
} from '../../src/server/turn/turnPorts';

export type FakeTurnStore = TurnStore & {
  claims: { campaignId: string; leaseSeconds: number }[];
  finished: {
    campaignId: string;
    leaseId: string;
    events: readonly StepEvent[];
    proposalId: string | null;
  }[];
  failed: { campaignId: string; leaseId: string; error: StepFailure; retryable: boolean }[];
  positions: string[];
  told: { leaseId: string; progress: GmProgress }[];
};

type Options = {
  /** What `claim` hands out; null for nothing to do. */
  claim: TurnClaim | null;
  /** Where the round stands once the step is finished, failed or not claimed. */
  position: TurnPosition | null;
  /** What the step's finish or fail says; null for a lease that is no longer the one held. */
  after?: TurnPosition | null;
  board?: string | null;
  companion?: string | null;
  progressThrows?: boolean;
};

/** A turn store that follows the contract of the three functions of the database, for a single step. */
export function createFakeTurnStore(options: Options): FakeTurnStore {
  const after = options.after === undefined ? options.position : options.after;
  const fake: FakeTurnStore = {
    claims: [],
    finished: [],
    failed: [],
    positions: [],
    told: [],
    async progress(_campaignId, leaseId, progress) {
      if (options.progressThrows) throw new Error('no progress');
      fake.told.push({ leaseId, progress });
    },
    async claim(campaignId, leaseSeconds) {
      fake.claims.push({ campaignId, leaseSeconds });
      return options.claim;
    },
    async finish(campaignId, leaseId, events, proposalId) {
      fake.finished.push({ campaignId, leaseId, events, proposalId });
      return after;
    },
    async fail(campaignId, leaseId, error, retryable) {
      fake.failed.push({ campaignId, leaseId, error, retryable });
      return after;
    },
    async position(campaignId) {
      fake.positions.push(campaignId);
      return options.position;
    },
    async activeBoard() {
      return options.board === undefined ? 'b0000000-0000-4000-8000-000000000001' : options.board;
    },
    async companionOf() {
      return options.companion === undefined ? 'ch1' : options.companion;
    },
  };
  return fake;
}

export type FakeRoundLog = RoundLog & { queries: RoundLogQuery[]; lines: TurnLine[] };

export function createFakeRoundLog(lines: TurnLine[] = []): FakeRoundLog {
  const fake: FakeRoundLog = {
    lines,
    queries: [],
    async recent(query) {
      fake.queries.push(query);
      return fake.lines;
    },
  };
  return fake;
}
