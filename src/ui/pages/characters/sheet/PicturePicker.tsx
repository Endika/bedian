import { useEffect, useRef, useState } from 'preact/hooks';
import { blobSource } from '../../../../application/assets/blobSource';
import { inspectImage } from '../../../../application/assets/compressImage';
import type { PortraitCrop } from '../../../../application/assets/cropPortrait';
import { compressErrorMessage } from '../../../../application/assets/messages';
import { previewOf, START_CONTROLS } from '../../../../application/assets/portraitEditor';
import { uploadPortrait } from '../../../../application/assets/savePortrait';
import { STAGE_LABELS, type UploadStage } from '../../../../application/assets/uploadImage';
import { useServices } from '../../../services/ServicesProvider';

const ACCEPTED = 'image/jpeg,image/png,image/webp';
const SIDE = 64;

/** Reads the picked file as a picture, or says that it cannot. */
const loadPicture = (url: string): Promise<HTMLImageElement | null> =>
  new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });

/** Lets the person give something a picture of its own, the centre square of a photo, which is sent as it is picked. */
export function PicturePicker({
  busy,
  onBusy,
  onChange,
}: {
  readonly busy: boolean;
  readonly onBusy: (busy: boolean) => void;
  /** The file it is kept in, or null once it is taken away. */
  readonly onChange: (assetId: string | null) => void;
}) {
  const { assets, uploads } = useServices();
  const picker = useRef<HTMLInputElement>(null);
  const [shown, setShown] = useState<string | null>(null);
  const [stage, setStage] = useState<UploadStage | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(
    () => () => {
      if (shown !== null) URL.revokeObjectURL(shown);
    },
    [shown],
  );

  /** What went wrong, or null when the picture is kept. */
  const keep = async (file: File): Promise<string | null> => {
    const inspected = await inspectImage(blobSource(file));
    if (!inspected.ok) return compressErrorMessage(inspected.error);
    const url = URL.createObjectURL(file);
    const image = await loadPicture(url);
    const size = image && { width: image.naturalWidth, height: image.naturalHeight };
    const centre = size && previewOf(size, START_CONTROLS, SIDE);
    if (!centre) {
      URL.revokeObjectURL(url);
      return compressErrorMessage('unreadable');
    }
    const { crop }: { crop: PortraitCrop } = centre;
    const sent = await uploadPortrait(
      { assets, ...uploads },
      image as HTMLImageElement,
      crop,
      setStage,
    );
    if (!sent.ok) {
      URL.revokeObjectURL(url);
      return sent.message;
    }
    setShown(url);
    onChange(sent.assetId);
    return null;
  };

  const pick = async (event: Event) => {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setError(null);
    onBusy(true);
    setError(await keep(file));
    setStage(null);
    onBusy(false);
  };

  return (
    <div class="sheet-picture-field">
      <p class="wz-hint">Lleva la imagen del objeto del que parte, o la que tú le pongas.</p>
      <div class="sheet-picture">
        {shown === null ? null : (
          <img
            class="item-image"
            src={shown}
            alt="La imagen que le has puesto"
            width={SIDE}
            height={SIDE}
          />
        )}
        <input
          ref={picker}
          class="visually-hidden"
          type="file"
          accept={ACCEPTED}
          tabIndex={-1}
          aria-label="Elegir una imagen"
          onChange={pick}
        />
        <button
          type="button"
          class="button button-quiet"
          disabled={busy}
          onClick={() => (picker.current as HTMLInputElement).click()}
        >
          {shown === null ? 'Ponerle una imagen' : 'Cambiar la imagen'}
        </button>
        {shown === null ? null : (
          <button
            type="button"
            class="button button-quiet"
            disabled={busy}
            onClick={() => {
              setShown(null);
              onChange(null);
            }}
          >
            Quitar la imagen
          </button>
        )}
      </div>
      <div role="status">{stage === null ? '' : STAGE_LABELS[stage]}</div>
      {error === null ? null : (
        <p class="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
