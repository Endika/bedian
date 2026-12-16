export type AccountError = 'network' | 'unknown';

export type Result = { ok: true } | { ok: false; error: AccountError };

type Profile = { displayName: string; createdAt: string };

export type OwnData = {
  userId: string;
  email: string;
  displayName: string;
  createdAt: string;
  /** The id of the colour of the dice, null for the default die or if it could not be read. */
  dieColor: string | null;
};

export type ProfileResult = { ok: true; profile: Profile } | { ok: false; error: AccountError };

/** The id of the colour of the person's dice, or null for the default die. */
export type DieColorResult =
  | { ok: true; dieColor: string | null }
  | { ok: false; error: AccountError };

export type ExportResult = { ok: true; data: OwnData } | { ok: false; error: AccountError };

export type AccountGateway = {
  getProfile(userId: string): Promise<ProfileResult>;
  updateDisplayName(userId: string, displayName: string): Promise<Result>;
  /** Read apart from the profile, so a database that does not have the column yet leaves the name alone. */
  getDieColor(userId: string): Promise<DieColorResult>;
  updateDieColor(userId: string, dieColor: string | null): Promise<Result>;
  deleteOwnAccount(): Promise<Result>;
  exportOwnData(): Promise<ExportResult>;
};
