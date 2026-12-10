export type AccountError = 'network' | 'unknown';

export type Result = { ok: true } | { ok: false; error: AccountError };

type Profile = { displayName: string; createdAt: string };

export type OwnData = { userId: string; email: string; displayName: string; createdAt: string };

export type ProfileResult = { ok: true; profile: Profile } | { ok: false; error: AccountError };

export type ExportResult = { ok: true; data: OwnData } | { ok: false; error: AccountError };

export type AccountGateway = {
  getProfile(userId: string): Promise<ProfileResult>;
  updateDisplayName(userId: string, displayName: string): Promise<Result>;
  deleteOwnAccount(): Promise<Result>;
  exportOwnData(): Promise<ExportResult>;
};
