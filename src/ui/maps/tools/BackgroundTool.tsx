import { useRef, useState } from 'preact/hooks';
import type { StoredAsset } from '../../../application/assets/AssetGateway';
import { blobSource } from '../../../application/assets/blobSource';
import {
  STAGE_LABELS,
  type UploadStage,
  uploadImage,
} from '../../../application/assets/uploadImage';
import { describeMissing, missingCells } from '../../../application/board/editor/calibration';
import type { GridMap } from '../../../domain/board/GridMap';
import { useServices } from '../../services/ServicesProvider';
import type { BackgroundState } from '../useBackgroundImage';

const ACCEPTED = 'image/jpeg,image/png,image/webp';

type Props = {
  map: GridMap;
  background: BackgroundState;
  onUploaded(asset: StoredAsset): void;
  onCalibrate(): void;
  /** Shows or hides the grid of Bedian on the table. */
  onGridShown(shown: boolean): void;
  /** Shows or hides the walls and windows of Bedian on the table. */
  onWallsShown(shown: boolean): void;
  /** Whether the editor draws the map as the table will, without a grid that is hidden. */
  previewing: boolean;
  onPreview(on: boolean): void;
  onRemove(): void;
  onRetry(): void;
};

/**
 * The body of the Fondo panel: pick a picture (it is shrunk and sent to the bucket while the person
 * waits, with what is being done in words), see how the grid sits on it, calibrate it again or take it off.
 */
export function BackgroundTool({
  map,
  background,
  onUploaded,
  onCalibrate,
  onGridShown,
  onWallsShown,
  previewing,
  onPreview,
  onRemove,
  onRetry,
}: Props) {
  const { assets, uploads } = useServices();
  const picker = useRef<HTMLInputElement>(null);
  const [stage, setStage] = useState<UploadStage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = stage !== null;
  const present = background.status !== 'none';

  const pick = async (event: Event) => {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || busy) return;
    setError(null);
    const outcome = await uploadImage({ assets, ...uploads }, blobSource(file), 'image', setStage);
    setStage(null);
    if (outcome.ok) onUploaded(outcome.asset);
    else setError(outcome.message);
  };

  const missing =
    background.status === 'ready'
      ? describeMissing(missingCells(map, map.grid, background.image))
      : null;

  return (
    <div class="background-tool">
      <p class="panel-lead">
        {present
          ? 'La imagen va bajo la rejilla del mapa. Si las casillas no coinciden con el dibujo, calibra la rejilla.'
          : 'Pon una imagen bajo la rejilla: un mapa dibujado, una foto de una mesa o un plano. Admite JPEG, PNG y WebP.'}
      </p>
      <input
        ref={picker}
        class="visually-hidden"
        type="file"
        accept={ACCEPTED}
        tabIndex={-1}
        aria-label="Elegir una imagen de fondo"
        onChange={pick}
      />
      {background.status === 'loading' ? (
        <p role="status" class="form-note">
          Abriendo la imagen del fondo…
        </p>
      ) : null}
      {background.status === 'failed' ? (
        <div class="background-failed">
          <p class="form-error" role="alert">
            {background.message}
          </p>
          <button type="button" class="tool" onClick={onRetry}>
            Reintentar
          </button>
        </div>
      ) : null}
      {background.status === 'ready' ? (
        <p class="background-facts">
          Imagen de {background.image.width} × {background.image.height} píxeles, con casillas de{' '}
          {map.grid.cellPx} píxeles.
        </p>
      ) : null}
      {missing ? <p class="form-note">{missing}</p> : null}
      {map.background ? (
        <>
          <label class="check-inline">
            <input
              type="checkbox"
              checked={map.gridShown}
              onChange={(event) => onGridShown(event.currentTarget.checked)}
            />
            Mostrar la rejilla de Bedian
          </label>
          <label class="check-inline">
            <input
              type="checkbox"
              checked={map.wallsShown}
              onChange={(event) => onWallsShown(event.currentTarget.checked)}
            />
            Dibujar los muros de Bedian
          </label>
          {map.gridShown && map.wallsShown ? null : (
            <>
              {map.gridShown ? null : (
                <p class="form-note">
                  En la mesa solo se verá la rejilla de la imagen. Aquí sigue la de Bedian para que
                  puedas colocar los muros.
                </p>
              )}
              {map.wallsShown ? null : (
                <p class="form-note">
                  En la mesa no se dibujarán los muros ni las ventanas, solo las puertas; siguen
                  bloqueando el paso y la vista. Aquí se ven para que puedas editarlos.
                </p>
              )}
              <label class="check-inline">
                <input
                  type="checkbox"
                  checked={previewing}
                  onChange={(event) => onPreview(event.currentTarget.checked)}
                />
                Ver el plano como se verá en la mesa
              </label>
            </>
          )}
        </>
      ) : null}
      {busy ? (
        <p role="status" class="background-progress">
          <progress aria-label="Subiendo la imagen" />
          {STAGE_LABELS[stage]}
        </p>
      ) : null}
      {error ? (
        <p class="form-error" role="alert">
          {error}
        </p>
      ) : null}
      <div class="background-actions">
        <button
          type="button"
          class={present ? 'tool' : 'tool tool-primary'}
          aria-disabled={busy ? 'true' : undefined}
          onClick={() => !busy && (picker.current as HTMLInputElement).click()}
        >
          {present ? 'Cambiar la imagen' : 'Subir una imagen'}
        </button>
        {background.status === 'ready' ? (
          <button type="button" class="tool tool-primary" onClick={onCalibrate}>
            Calibrar la rejilla
          </button>
        ) : null}
        {present ? (
          <button
            type="button"
            class="tool tool-danger"
            aria-disabled={busy ? 'true' : undefined}
            onClick={() => !busy && onRemove()}
          >
            Quitar el fondo
          </button>
        ) : null}
      </div>
    </div>
  );
}
