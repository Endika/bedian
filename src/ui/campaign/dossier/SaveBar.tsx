import type { Ref } from 'preact';
import { useMemo } from 'preact/hooks';
import { describeIssue } from '../../../application/campaign/dossier/dossierIssueMessages';
import {
  barCounts,
  firstToFix,
  warningLines,
} from '../../../application/campaign/dossier/dossierSaveCheck';
import { sizeNotice } from '../../../application/campaign/dossier/dossierSize';
import type { DossierPending } from '../../../application/campaign/dossier/dossierStatus';
import { MAP_WORKING_MESSAGE } from '../../../application/campaign/dossier/writerMessages';
import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import { MapGenerationNotice } from './MapGenerationNotice';
import { SaveWarnings } from './SaveWarnings';
import { FAILURE_ID, SAVE_ID, type useDossierSave } from './useDossierSave';
import type { useMapGeneration } from './useMapGeneration';

const DRAFT_LOST_MESSAGE =
  'Este navegador no deja guardar el borrador: guarda el dosier antes de salir.';

type Props = {
  bar: Ref<HTMLDivElement>;
  draft: Dossier;
  pending: readonly DossierPending[];
  dirty: boolean;
  draftKept: boolean;
  /** The last thing that was done. */
  heard: string;
  save: ReturnType<typeof useDossierSave>;
  maps: ReturnType<typeof useMapGeneration>;
  onSaveAnyway(): void;
  onGoTo(entry: DossierPending): void;
};

/** What the dossier lacks, how the work on it goes and the button that saves it. */
export function SaveBar({
  bar,
  draft,
  pending,
  dirty,
  draftKept,
  heard,
  save,
  maps,
  onSaveAnyway,
  onGoTo,
}: Props) {
  const { saving, issue, failure } = save;
  const drawing = maps.working !== null;
  const size = useMemo(() => sizeNotice(draft), [draft]);
  const counts = barCounts(pending);
  const first = firstToFix(pending);
  const listed = save.reviewing ? warningLines(draft, pending) : null;
  const status = drawing
    ? MAP_WORKING_MESSAGE
    : maps.notice?.kind === 'cancelled'
      ? maps.notice.text
      : heard;

  return (
    <div class="dossier-bar" ref={bar}>
      {listed ? (
        <SaveWarnings
          lines={listed.lines}
          more={listed.more}
          onSave={onSaveAnyway}
          onReview={save.review}
        />
      ) : null}
      <div class="dossier-notices">
        <p class="form-status" role="status">
          {status}
        </p>
        {issue?.path === '' ? (
          <p class="form-error" role="alert">
            {describeIssue(issue)}
          </p>
        ) : null}
        {failure ? (
          <p id={FAILURE_ID} class="form-error" role="alert" tabIndex={-1}>
            {failure}
          </p>
        ) : null}
        <MapGenerationNotice
          working={drawing}
          seconds={maps.seconds}
          notice={maps.notice}
          unsaved={maps.unsaved}
          onCancel={maps.cancel}
          onRetry={maps.retrySave}
          onDiscard={maps.discard}
        />
        {size ? <p class="form-note">{size}</p> : null}
        {draftKept ? null : <p class="form-note">{DRAFT_LOST_MESSAGE}</p>}
        {counts.required || counts.warned ? (
          <p class="dossier-pending">
            {counts.required ? (
              <span class="dossier-pending-required">
                <span aria-hidden="true">✕</span> {counts.required}
              </span>
            ) : null}
            {counts.warned ? (
              <span>
                <span aria-hidden="true">▲</span> {counts.warned}
              </span>
            ) : null}
          </p>
        ) : null}
        {dirty ? <p class="form-note">Tienes cambios sin guardar.</p> : null}
      </div>
      <div class="dossier-actions">
        {first ? (
          <button type="button" class="button button-quiet" onClick={() => onGoTo(first)}>
            Ir al primero
          </button>
        ) : null}
        <button
          id={SAVE_ID}
          class="button"
          type="submit"
          aria-disabled={saving || !dirty ? 'true' : undefined}
        >
          {saving ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </div>
  );
}
