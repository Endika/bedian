import type {
  Advanced,
  TurnError,
  TurnGateway,
  TurnResult,
} from '../../src/application/table/TurnGateway';
import { IDLE_TURN, type TurnState } from '../../src/application/table/TurnState';

export type FakeTurn = TurnGateway & {
  /** Where the round stands, for the next `read`. */
  state: TurnState;
  /** What each call was, in order: `read`, `advance` (`advance:on` when it is to go on), `end:<round>` and `retry`. */
  calls: string[];
  /** What the next `advance` calls answer, one each; once spent, nothing was done. */
  answers: Advanced[];
  /** Runs when an `advance` is asked for, before it answers: the round may move meanwhile. */
  onAdvance: (() => void) | null;
  /** The failure every call answers with, while there is one. */
  failure: TurnError | null;
  /** What `endGmAnswer` and `retry` say. */
  accepted: boolean;
};

/** A round kept in memory: a test moves it by hand and says what the server would answer. */
export function createFakeTurn(state: TurnState = IDLE_TURN): FakeTurn {
  const answer = <T>(value: T): TurnResult<T> =>
    fake.failure ? { ok: false, error: fake.failure } : { ok: true, value };
  const fake: FakeTurn = {
    state,
    calls: [],
    answers: [],
    onAdvance: null,
    failure: null,
    accepted: true,
    async read() {
      fake.calls.push('read');
      return answer(fake.state);
    },
    async advance(_campaignId, goOn) {
      fake.calls.push(goOn ? 'advance:on' : 'advance');
      fake.onAdvance?.();
      return answer(fake.answers.shift() ?? { ran: 'none', next: 'idle' });
    },
    async endGmAnswer(_campaignId, round) {
      fake.calls.push(`end:${round}`);
      return answer(fake.accepted);
    },
    async retry() {
      fake.calls.push('retry');
      return answer(fake.accepted);
    },
  };
  return fake;
}

/** A round with the players, with what a test changes laid over it. */
export const turnState = (changes: Partial<TurnState> = {}): TurnState => ({
  ...IDLE_TURN,
  ...changes,
});
