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
  /** The size of the file as it will be sent; the server refuses a file that is another size. */
  bytes: number;
  width: number;
  height: number;
};

/** The place the server reserved for one file, and what the `PUT` to it must carry. */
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
  /** A URL for each file the person may see; the others are left out. */
  urls: Record<string, string>;
  expiresAt: string;
};

export type OwnAsset = StoredAsset & { status: 'pending' | 'ready'; createdAt: string };

/**
 * Files live in a private bucket the browser never sees: the server decides the place, the limits
 * and who may read, and the browser only gets short-lived URLs.
 */
export type AssetGateway = {
  requestUpload(request: UploadRequest): Promise<AssetResult<UploadTicket>>;
  /** Asks the server to check what was uploaded; a file that is not what it said is deleted. */
  confirmUpload(assetId: string): Promise<AssetResult<StoredAsset>>;
  signUrls(assetIds: readonly string[]): Promise<AssetResult<SignedUrls>>;
  /**
   * Tells the server that the person has just stopped using these files, so that it forgets at once the ones
   * nothing else uses. What the server cannot confirm as the person's and unused is left alone.
   */
  tidy(assetIds: readonly string[]): Promise<AssetResult<null>>;
  /** The files of the person, for the export of their data. */
  exportMine(): Promise<AssetResult<readonly OwnAsset[]>>;
};
