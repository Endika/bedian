export const autoCompanionsKey = (campaignId: string): string =>
  `bedian.table.companions.auto.v1.${campaignId}`;

const OFF = 'off';

/** Whether the companions play on their own at this table; on until the game master turns it off. */
export function readAutoCompanions(
  storage: Pick<Storage, 'getItem'> | null,
  campaignId: string,
): boolean {
  try {
    // A missing storage throws here and takes the same path as a refusing one.
    return storage!.getItem(autoCompanionsKey(campaignId)) !== OFF;
  } catch {
    return true;
  }
}

/** Keeps the choice for next time; a browser that refuses is no reason to stop. */
export function rememberAutoCompanions(
  storage: Pick<Storage, 'setItem'> | null,
  campaignId: string,
  on: boolean,
): void {
  try {
    // A missing storage throws here and takes the same path as a refusing one.
    storage!.setItem(autoCompanionsKey(campaignId), on ? 'on' : OFF);
  } catch {
    // Nothing to do: the choice is only a convenience.
  }
}
