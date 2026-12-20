import {
  DISCARD_MAP_LABEL,
  RETRY_SAVE_LABEL,
} from '../../../application/campaign/dossier/placeMapMessages';
import {
  flourishAt,
  MAP_FLOURISHES,
  MAP_WORKING_NOTE,
} from '../../../application/campaign/dossier/writerMessages';
import type { MapNotice } from './useMapGeneration';

type Props = {
  working: boolean;
  seconds: number;
  notice: MapNotice | null;
  /** A map was drawn that the library has not kept. */
  unsaved: boolean;
  onCancel(): void;
  onRetry(): void;
  onDiscard(): void;
};

/** What the screen shows besides its status line while the AI draws a map: the wait, why it stopped if it failed, and how many traps and secrets a finished map hides. */
export function MapGenerationNotice({
  working,
  seconds,
  notice,
  unsaved,
  onCancel,
  onRetry,
  onDiscard,
}: Props) {
  return (
    <div class="dossier-map-notice">
      {working ? (
        <>
          <p class="form-note" aria-hidden="true">
            {flourishAt(seconds, MAP_FLOURISHES)}
          </p>
          <p class="form-note">{MAP_WORKING_NOTE}</p>
          <button
            id="dossier-map-cancel"
            class="button button-quiet"
            type="button"
            onClick={onCancel}
          >
            Cancelar la espera
          </button>
        </>
      ) : null}
      {notice?.kind === 'failed' ? (
        <p class="form-error" role="alert">
          {notice.text}
        </p>
      ) : null}
      {notice?.kind === 'hidden' ? (
        <p class="form-note" role="status">
          {notice.text}
        </p>
      ) : null}
      {unsaved ? (
        <div class="dossier-actions">
          <button
            id="dossier-map-retry"
            class="button button-quiet"
            type="button"
            onClick={onRetry}
          >
            {RETRY_SAVE_LABEL}
          </button>
          <button
            id="dossier-map-discard"
            class="button button-quiet"
            type="button"
            onClick={onDiscard}
          >
            {DISCARD_MAP_LABEL}
          </button>
        </div>
      ) : null}
    </div>
  );
}
