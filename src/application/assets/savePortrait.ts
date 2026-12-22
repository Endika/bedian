import type { CharacterRepository } from '../character/CharacterRepository';
import { characterErrorMessage } from '../character/messages';
import { blobSource } from './blobSource';
import { PORTRAIT_OPTIONS, type PortraitCrop } from './cropPortrait';
import type { PortraitCutter } from './portraitEditor';
import { type UploadStage, type UploadTools, uploadImage } from './uploadImage';

export const CUT_FAILED_MESSAGE =
  'No se ha podido recortar la foto: puede que el navegador no sepa dibujarla. Prueba con otra.';

export type SavedPortrait = { ok: true; assetId: string } | { ok: false; message: string };

/** Cuts a square out of the picture and sends it to the bucket, small enough for a face or an item. */
export async function uploadPortrait(
  tools: UploadTools & { cut: PortraitCutter },
  image: CanvasImageSource,
  crop: PortraitCrop,
  onStage: (stage: UploadStage) => void,
): Promise<SavedPortrait> {
  const cut = await tools.cut(image, crop);
  if (!cut) return { ok: false, message: CUT_FAILED_MESSAGE };
  const uploaded = await uploadImage(tools, blobSource(cut), 'portrait', onStage, PORTRAIT_OPTIONS);
  return uploaded.ok ? { ok: true, assetId: uploaded.asset.id } : uploaded;
}

/**
 * Cuts the portrait out of the picture, sends it to the bucket as a portrait of the person and gives it to the
 * character, saying in words what went wrong where something did.
 */
export async function savePortrait(
  tools: UploadTools & { cut: PortraitCutter },
  characters: Pick<CharacterRepository, 'setPortrait'>,
  characterId: string,
  image: CanvasImageSource,
  crop: PortraitCrop,
  onStage: (stage: UploadStage) => void,
): Promise<SavedPortrait> {
  const uploaded = await uploadPortrait(tools, image, crop, onStage);
  if (!uploaded.ok) return uploaded;
  const given = await characters.setPortrait(characterId, uploaded.assetId);
  return given.ok ? uploaded : { ok: false, message: characterErrorMessage(given.error) };
}
