import { type BoardTown, QUIET_TOWN } from '../../src/application/ambient/chatter';
import type { TownError, TownGateway } from '../../src/application/ambient/TownGateway';
import type { Town } from '../../src/domain/ambient/Town';

/** The people of the places, in memory, by campaign and place; every call fails with `failure` while there is one. */
export function createFakeTowns(
  options: {
    stored?: Readonly<Record<string, Town>>;
    failure?: TownError;
    onBoard?: BoardTown;
  } = {},
): TownGateway & { stored: Map<string, Town>; failure: TownError | undefined } {
  const stored = new Map(Object.entries(options.stored ?? {}));
  const fake = {
    stored,
    failure: options.failure,
    async load(campaignId: string, placeId: string) {
      return fake.failure
        ? ({ ok: false, error: fake.failure } as const)
        : ({ ok: true, value: stored.get(`${campaignId}/${placeId}`) ?? null } as const);
    },
    async save(campaignId: string, placeId: string, town: Town) {
      if (fake.failure) return { ok: false, error: fake.failure } as const;
      stored.set(`${campaignId}/${placeId}`, structuredClone(town));
      return { ok: true, value: null } as const;
    },
    async everybody(campaignId: string) {
      if (fake.failure) return { ok: false, error: fake.failure } as const;
      const people = [...stored].flatMap(([key, town]) =>
        key.startsWith(`${campaignId}/`) ? town.people : [],
      );
      return { ok: true, value: people } as const;
    },
    async onBoard() {
      return fake.failure
        ? ({ ok: false, error: fake.failure } as const)
        : ({ ok: true, value: options.onBoard ?? QUIET_TOWN } as const);
    },
    async exportMine() {
      return { ok: true, value: [] } as const;
    },
  };
  return fake as never;
}
