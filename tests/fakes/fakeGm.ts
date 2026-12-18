import type {
  GmGateway,
  GmResult,
  GmTurnAnswer,
  GmTurnRequest,
} from '../../src/application/ai/GmGateway';

export type FakeGm = GmGateway & {
  /** Every request received, in order. */
  readonly requests: readonly GmTurnRequest[];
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
export function createFakeGm(answers: readonly GmResult<GmTurnAnswer>[] = []): FakeGm {
  const requests: GmTurnRequest[] = [];
  return {
    requests,
    async takeTurn(request) {
      const answer = answers[requests.length] ?? { ok: true, value: QUIET };
      requests.push(request);
      return answer;
    },
  };
}
