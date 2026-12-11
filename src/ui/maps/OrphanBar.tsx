import { useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import type { DraftStore, MapDraftRecord } from '../../application/board/editor/draftStore';
import { saveDraftAsNewMap } from '../../application/board/editor/libraryActions';
import { mapErrorMessage } from '../../application/board/messages';
import { withBase } from '../../application/navigation/paths';
import { useServices } from '../services/ServicesProvider';
import { ConfirmBar } from './ConfirmBar';

type Props = { id: string; draft: MapDraftRecord; drafts: DraftStore };

/** The map was deleted elsewhere but its draft is still here: keep the work as a new map, or let it go. */
export function OrphanBar({ id, draft, drafts }: Props) {
  const { maps } = useServices();
  const { route } = useLocation();
  const [problem, setProblem] = useState<string | null>(null);

  const saveAsNew = async () => {
    setProblem(null);
    const newId = crypto.randomUUID();
    const result = await saveDraftAsNewMap(maps, drafts, id, newId, draft);
    if (result.ok) route(withBase(`/mapas/${newId}`));
    else setProblem(mapErrorMessage(result.error));
  };

  const discard = () => {
    drafts.clear(id);
    route(withBase('/mapas'));
  };

  return (
    <>
      <ConfirmBar
        question="Este mapa ya no existe en tu mapoteca, pero tu borrador sigue aquí. ¿Qué hacemos con él?"
        confirmLabel="Guardar como mapa nuevo"
        cancelLabel="Descartar"
        onConfirm={saveAsNew}
        onCancel={discard}
      />
      {problem ? (
        <p class="form-error" role="alert">
          {problem}
        </p>
      ) : null}
    </>
  );
}
