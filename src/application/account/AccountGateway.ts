export type AccountError = 'network' | 'unknown';

export type Result = { ok: true } | { ok: false; error: AccountError };

type Profile = {
  displayName: string;
  createdAt: string;
  /** The id of the colour of the person's dice, or null for the default die. */
  dieColor: string | null;
};

export type OwnData = Profile & { userId: string; email: string };

export type ProfileResult = { ok: true; profile: Profile } | { ok: false; error: AccountError };

export type ExportResult = { ok: true; data: OwnData } | { ok: false; error: AccountError };

export type AccountGateway = {
  getProfile(userId: string): Promise<ProfileResult>;
  updateDisplayName(userId: string, displayName: string): Promise<Result>;
  updateDieColor(userId: string, dieColor: string | null): Promise<Result>;
  deleteOwnAccount(): Promise<Result>;
  exportOwnData(): Promise<ExportResult>;
};
