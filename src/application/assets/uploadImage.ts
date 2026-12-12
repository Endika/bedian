import type { AssetGateway, AssetKind, StoredAsset } from './AssetGateway';
import { type CompressOptions, compressImage } from './compressImage';
import type { ImageEncoder, ImageSource } from './ImageEncoder';
import { assetErrorMessage, compressErrorMessage } from './messages';

/** Sends the bytes to the place the server reserved, with the headers it signed; false when they did not arrive. */
export type PutObject = (
  url: string,
  headers: Readonly<Record<string, string>>,
  bytes: Uint8Array,
) => Promise<boolean>;

/** What is being done, for the person to see while they wait. */
export type UploadStage = 'preparing' | 'sending' | 'checking';

export const STAGE_LABELS: Readonly<Record<UploadStage, string>> = {
  preparing: 'El copista prepara la imagen…',
  sending: 'Llevando la imagen al baúl…',
  checking: 'El guardián comprueba el fichero…',
};

export const SEND_FAILED_MESSAGE =
  'El mensajero no ha podido llegar al baúl: revisa la conexión e inténtalo de nuevo.';

export type UploadOutcome = { ok: true; asset: StoredAsset } | { ok: false; message: string };

export type UploadTools = { assets: AssetGateway; encoder: ImageEncoder; put: PutObject };

/**
 * Shrinks and recodes the picked file, asks the server for a place for it, sends it there and has the
 * server check what arrived. Each failure is answered in words the person can act on.
 */
export async function uploadImage(
  tools: UploadTools,
  source: ImageSource,
  kind: AssetKind,
  onStage: (stage: UploadStage) => void,
  options: CompressOptions = {},
): Promise<UploadOutcome> {
  onStage('preparing');
  const compressed = await compressImage(source, tools.encoder, options);
  if (!compressed.ok) return { ok: false, message: compressErrorMessage(compressed.error) };
  const { bytes, type, width, height } = compressed.value;

  onStage('sending');
  const ticket = await tools.assets.requestUpload({
    kind,
    type,
    bytes: bytes.length,
    width,
    height,
  });
  if (!ticket.ok) return { ok: false, message: assetErrorMessage(ticket.error) };
  const { assetId, url, headers } = ticket.value;
  if (!(await tools.put(url, headers, bytes))) return { ok: false, message: SEND_FAILED_MESSAGE };

  onStage('checking');
  const stored = await tools.assets.confirmUpload(assetId);
  if (!stored.ok) return { ok: false, message: assetErrorMessage(stored.error) };
  return { ok: true, asset: stored.value };
}

export type UrlOutcome = { ok: true; url: string } | { ok: false; message: string };

/** The address to read one stored file from, for a short while. */
export async function assetUrl(assets: AssetGateway, assetId: string): Promise<UrlOutcome> {
  const signed = await assets.signUrls([assetId]);
  if (!signed.ok) return { ok: false, message: assetErrorMessage(signed.error) };
  const url = signed.value.urls[assetId];
  return url === undefined
    ? { ok: false, message: assetErrorMessage('not_found') }
    : { ok: true, url };
}
