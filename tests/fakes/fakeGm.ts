import type {
  GmGateway,
  GmResult,
  GmTurnAnswer,
  GmTurnRequest,
  StoryOpened,
} from '../../src/application/ai/GmGateway';

export type FakeGm = GmGateway & {
  /** Every request received, in order. */
  readonly requests: readonly GmTurnRequest[];
  /** The campaigns whose story was asked to open, in order. */
  readonly opened: readonly string[];
  /** The arrivals asked for, by the line that asked for their map. */
  readonly arrivals: readonly number[];
};

const QUIET: GmTurnAnswer = {
  actor: 'ia',
  steps: 1,
  stop: 'done',
  blocks: [{ kind: 'narration', text: 'The scene falls quiet.' }],
  refused: false,
  spoke: [],
  tools: [],
};

/**
 * A gateway that answers each turn with the next of `answers`, and the quiet closing turn after them.
 */
export function createFakeGm(
  answers: readonly GmResult<GmTurnAnswer>[] = [],
  opening: GmResult<StoryOpened> = { ok: true, value: { narrated: 1 } },
): FakeGm {
  const requests: GmTurnRequest[] = [];
  const opened: string[] = [];
  const arrivals: number[] = [];
  return {
    requests,
    opened,
    arrivals,
    async tellArrival(_campaignId, request) {
      arrivals.push(request);
      return opening;
    },
    allowance: async () => ({
      ok: true,
      value: { spentPercent: 35, renewsAt: '2026-12-29T00:00:00.000Z', monthSpent: false },
    }),
    async openStory(campaignId) {
      opened.push(campaignId);
      return opening;
    },
    async takeTurn(request) {
      const answer = answers[requests.length] ?? { ok: true, value: QUIET };
      requests.push(request);
      return answer;
    },
  };
}
