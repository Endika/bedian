export type AssetError =
  | 'invalid_request'
  | 'unsupported_type'
  | 'too_large'
  | 'quota_exceeded'
  | 'not_found'
  | 'not_uploaded'
  | 'rejected'
  | 'network'
  | 'unknown';

export type AssetResult<T> = { ok: true; value: T } | { ok: false; error: AssetError };

export type AssetKind = 'image' | 'portrait';

export type UploadRequest = {
  kind: AssetKind;
  type: 'image/webp' | 'image/jpeg';
  /** The server refuses a file of any other size. */
  bytes: number;
  width: number;
  height: number;
};

export type UploadTicket = {
  assetId: string;
  url: string;
  headers: { 'Content-Type': string; 'Cache-Control': string };
};

export type StoredAsset = {
  id: string;
  kind: AssetKind;
  bytes: number;
  width: number;
  height: number;
};

export type SignedUrls = {
  /** Files the person may not see are left out. */
  urls: Record<string, string>;
  expiresAt: string;
};

export type OwnAsset = StoredAsset & { status: 'pending' | 'ready'; createdAt: string };

export type AssetGateway = {
  requestUpload(request: UploadRequest): Promise<AssetResult<UploadTicket>>;
  /** A file that is not what it said is deleted. */
  confirmUpload(assetId: string): Promise<AssetResult<StoredAsset>>;
  signUrls(assetIds: readonly string[]): Promise<AssetResult<SignedUrls>>;
  /** What the server cannot confirm as the person's and unused is left alone. */
  tidy(assetIds: readonly string[]): Promise<AssetResult<null>>;
  exportMine(): Promise<AssetResult<readonly OwnAsset[]>>;
};
