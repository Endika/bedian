import { NEVER_SAVED } from '../../../application/board/editor/draftStore';
import { ConfirmBar } from '../ConfirmBar';
import { OrphanBar } from '../OrphanBar';
import type { useMapSave } from './useMapSave';

const DRAFT_LOST_MESSAGE =
  'Este navegador no deja guardar el borrador: guarda el mapa antes de cerrar la pestaña o se perderán los cambios.';
const GENERATED_MESSAGE =
  'Este mapa aún no está guardado: revísalo, cámbialo lo que quieras y pulsa Guardar para añadirlo a tu mapoteca.';
const STALE_MESSAGE =
  'Este borrador parte de una versión anterior del mapa, que ha cambiado en otro sitio. Al guardar podrás elegir entre tu versión y la guardada.';

type Props = {
  id: string;
  /** The draft it started from is of an older version of the map. */
  stale: boolean;
  save: ReturnType<typeof useMapSave>;
  discarding: boolean;
  onKeepEditing(): void;
};

/** What there is to know, or to decide, about the draft and the saved map. */
export function EditorNotices({ id, stale, save, discarding, onKeepEditing }: Props) {
  return (
    <div class="map-notices">
      {save.draft.baseUpdatedAt === NEVER_SAVED ? (
        <p class="form-note">{GENERATED_MESSAGE}</p>
      ) : null}
      {stale ? <p class="form-note">{STALE_MESSAGE}</p> : null}
      {save.dirty && !save.draftKept ? (
        <p class="form-error" role="alert">
          {DRAFT_LOST_MESSAGE}
        </p>
      ) : null}
      {discarding ? (
        <ConfirmBar
          question="¿Descartar los cambios sin guardar? Se vuelve al último plano guardado."
          confirmLabel="Sí, descartar"
          onConfirm={save.keepStored}
          onCancel={onKeepEditing}
        />
      ) : null}
      {save.conflict ? (
        <ConfirmBar
          question="El mapa ha cambiado en otro sitio mientras lo editabas. ¿Qué versión se queda?"
          confirmLabel="Sobrescribir con mi versión"
          cancelLabel="Quedarme con la guardada"
          onConfirm={save.overwrite}
          onCancel={save.keepStored}
        />
      ) : null}
      {save.orphaned ? <OrphanBar id={id} drafts={save.drafts} draft={save.draft} /> : null}
      {save.problem ? (
        <p class="form-error" role="alert">
          {save.problem}
        </p>
      ) : null}
    </div>
  );
}
