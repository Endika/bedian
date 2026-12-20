import type {
  RestError,
  RestGateway,
  RestPreview,
  RestRequest,
} from '../../src/application/rest/RestGateway';

export type FakeRest = RestGateway & {
  /** The day of the table. */
  current: number;
  /** What the rest would do for each character. */
  members: RestPreview['members'];
  /** The failure every call answers with, while there is one: a table whose server has no rest answers `unavailable`. */
  failure: RestError | null;
  /** The failure only `apply` answers with. */
  applyFailure: RestError | null;
  /** The requests `apply` was made with, in order. */
  applied: RestRequest[];
  /** The ids `preview` was asked about, in order. */
  previews: (readonly string[] | null)[];
};

/** The days of one table kept in memory. */
export function createFakeRest(over: Partial<FakeRest> = {}): FakeRest {
  const fake: FakeRest = {
    current: 1,
    members: [],
    failure: null,
    applyFailure: null,
    applied: [],
    previews: [],
    day: async () =>
      fake.failure === null
        ? { ok: true, value: fake.current }
        : { ok: false, error: fake.failure },
    preview: async (_campaignId, characterIds) => {
      fake.previews.push(characterIds);
      return fake.failure === null
        ? { ok: true, value: { day: fake.current, members: fake.members } }
        : { ok: false, error: fake.failure };
    },
    apply: async (request) => {
      fake.applied.push(request);
      const failure = fake.failure ?? fake.applyFailure;
      if (failure !== null) return { ok: false, error: failure };
      fake.current += 1;
      return { ok: true, value: fake.current };
    },
    ...over,
  };
  return fake;
}
