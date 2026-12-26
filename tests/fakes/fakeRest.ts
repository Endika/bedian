import type {
  CastError,
  CastRequest,
  DayConditions,
  HitDiceView,
  JourneyPreview,
  NeedsMode,
  NeedsPreview,
  RestError,
  RestGateway,
  RestPreview,
  RestRequest,
  SleepPreview,
  SpendRequest,
  Spent,
  Trip,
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
  /** What the table says of the food and water of its days; null for a server that does not know them. */
  needs: NeedsPreview | null;
  /** What the table says of the save of its nights without sleep; null for a server that does not know it. */
  sleep: SleepPreview | null;
  /** What the table was asked about the save of its nights without sleep, in order. */
  sleeps: boolean[];
  /** The failure only `setSleepSaves` answers with. */
  sleepFailure: RestError | null;
  /** The ids `preview` was asked about, in order. */
  previews: (readonly string[] | null)[];
  /** What the game master said of the day each time `preview` was asked, in order. */
  previewConditions: DayConditions[];
  /** The modes the table was asked to count by, in order. */
  modes: NeedsMode[];
  /** The failure only `setNeeds` answers with. */
  needsFailure: RestError | null;
  /** What a journey comes to for the group, for a table whose server knows them. */
  journey: JourneyPreview | null;
  /** What the game master asked to close each time `preview` was asked, in order. */
  previewTrips: Trip[];
  /** What each character may see of its hit dice; the others see nothing. */
  hitDiceOf: Record<string, HitDiceView>;
  /** The characters `hitDice` was asked about, in order. */
  hitDiceAsked: string[];
  /** The requests `spend` was made with, in order. */
  spends: SpendRequest[];
  /** The failure only `spend` answers with. */
  spendFailure: RestError | null;
  /** The spells cast from the sheet, in order. */
  casts: CastRequest[];
  /** The failure only `cast` answers with. */
  castFailure: CastError | null;
  /** What a die that is spent gives. */
  spent: Spent;
};

/** The days of one table kept in memory. */
export function createFakeRest(over: Partial<FakeRest> = {}): FakeRest {
  const fake: FakeRest = {
    current: 1,
    members: [],
    failure: null,
    applyFailure: null,
    applied: [],
    needs: null,
    journey: null,
    sleep: null,
    sleeps: [],
    sleepFailure: null,
    previewTrips: [],
    previews: [],
    previewConditions: [],
    modes: [],
    needsFailure: null,
    hitDiceOf: {},
    hitDiceAsked: [],
    spends: [],
    spendFailure: null,
    casts: [],
    castFailure: null,
    spent: { healed: 6 },
    day: async () =>
      fake.failure === null
        ? { ok: true, value: fake.current }
        : { ok: false, error: fake.failure },
    preview: async (_campaignId, characterIds, conditions, trip) => {
      fake.previews.push(characterIds);
      fake.previewConditions.push(conditions);
      fake.previewTrips.push(trip);
      return fake.failure === null
        ? {
            ok: true,
            value: {
              day: fake.current,
              members: fake.members,
              needs: fake.needs,
              sleep: fake.sleep,
              journey: fake.journey,
            },
          }
        : { ok: false, error: fake.failure };
    },
    setNeeds: async (_campaignId, mode) => {
      fake.modes.push(mode);
      const failure = fake.failure ?? fake.needsFailure;
      return failure === null ? { ok: true, value: mode } : { ok: false, error: failure };
    },
    setSleepSaves: async (_campaignId, on) => {
      fake.sleeps.push(on);
      const failure = fake.failure ?? fake.sleepFailure;
      return failure === null ? { ok: true, value: on } : { ok: false, error: failure };
    },
    apply: async (request) => {
      fake.applied.push(request);
      const failure = fake.failure ?? fake.applyFailure;
      if (failure !== null) return { ok: false, error: failure };
      if (request.kind !== 'short' && !request.interrupted) fake.current += request.days;
      return { ok: true, value: fake.current };
    },
    hitDice: async (_campaignId, characterId) => {
      fake.hitDiceAsked.push(characterId);
      return fake.failure === null
        ? { ok: true, value: fake.hitDiceOf[characterId] ?? null }
        : { ok: false, error: fake.failure };
    },
    spend: async (request) => {
      fake.spends.push(request);
      const failure = fake.failure ?? fake.spendFailure;
      return failure === null ? { ok: true, value: fake.spent } : { ok: false, error: failure };
    },
    cast: async (request) => {
      fake.casts.push(request);
      const failure = fake.failure ?? fake.castFailure;
      return failure === null ? { ok: true } : { ok: false, error: failure };
    },
    ...over,
  };
  return fake;
}
