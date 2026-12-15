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
  onCancel(): void;
};

/** What the screen shows besides its status line while the AI draws a map: the wait, and why it stopped if it failed. */
export function MapGenerationNotice({ working, seconds, notice, onCancel }: Props) {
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
    </div>
  );
}
