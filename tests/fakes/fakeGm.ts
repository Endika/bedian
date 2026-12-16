import type {
  CompanionTurnRequest,
  GmGateway,
  GmResult,
  GmTurnAnswer,
  GmTurnRequest,
} from '../../src/application/ai/GmGateway';

export type FakeGm = GmGateway & {
  /** Every request received, in order. */
  readonly requests: readonly GmTurnRequest[];
  /** Every companion turn asked for, in order. */
  readonly companionRequests: readonly CompanionTurnRequest[];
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
 * The companions' turns come from `companionAnswers` the same way.
 */
export function createFakeGm(
  answers: readonly GmResult<GmTurnAnswer>[] = [],
  companionAnswers: readonly GmResult<GmTurnAnswer>[] = [],
): FakeGm {
  const requests: GmTurnRequest[] = [];
  const companionRequests: CompanionTurnRequest[] = [];
  return {
    requests,
    companionRequests,
    async takeTurn(request) {
      const answer = answers[requests.length] ?? { ok: true, value: QUIET };
      requests.push(request);
      return answer;
    },
    async takeCompanionTurn(request) {
      const answer = companionAnswers[companionRequests.length] ?? { ok: true, value: QUIET };
      companionRequests.push(request);
      return answer;
    },
  };
}
