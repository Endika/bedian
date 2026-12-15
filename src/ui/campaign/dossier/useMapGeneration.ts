import { useEffect, useMemo, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { createDraftStore } from '../../../application/board/editor/draftStore';
import { keepGeneratedMap } from '../../../application/board/editor/generatedMap';
import { mapWriterErrorMessage } from '../../../application/campaign/dossier/writerMessages';
import { createWriterRun } from '../../../application/campaign/writerRun';
import { withBase } from '../../../application/navigation/paths';
import { browserStorage } from '../../../application/shared/storage';
import { useServices } from '../../services/ServicesProvider';

export const CANCELLED_MESSAGE =
  'Has cancelado la espera. La IA puede seguir trabajando en el servidor, y su respuesta se descarta.';
export const NOT_KEPT_MESSAGE =
  'El mapa está listo, pero este navegador no deja guardar el borrador para abrirlo. Prueba en otra pestaña o con otro navegador.';

export type MapNotice = { kind: 'failed' | 'cancelled'; text: string };

/**
 * Asks the AI for the map of a place and, when it arrives, opens it in the map editor as a draft
 * that is not saved. One request at a time; the person may stop waiting.
 */
export function useMapGeneration(campaignId: string, userId: string) {
  const { writer } = useServices();
  const { route } = useLocation();
  const drafts = useMemo(() => createDraftStore(browserStorage(), userId), [userId]);
  const run = useMemo(
    () => createWriterRun((request: string) => writer.draftMap({ campaignId, request })),
    [writer, campaignId],
  );
  const [working, setWorking] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [notice, setNotice] = useState<MapNotice | null>(null);

  useEffect(() => () => run.cancel(), [run]);

  useEffect(() => {
    if (working === null) return;
    const timer = setInterval(() => setSeconds((now) => now + 1), 1000);
    return () => clearInterval(timer);
  }, [working]);

  return {
    /** The id of the place being drawn, if there is one. */
    working,
    seconds,
    notice,
    say: (text: string) => setNotice({ kind: 'failed', text }),
    async ask(placeId: string, request: string) {
      if (run.busy) return;
      setNotice(null);
      setSeconds(0);
      setWorking(placeId);
      const outcome = await run.start(request);
      if (outcome === null || outcome.kind === 'ignored') return;
      setWorking(null);
      if (outcome.kind === 'failed') {
        setNotice({ kind: 'failed', text: mapWriterErrorMessage(outcome.failure) });
        return;
      }
      const id = crypto.randomUUID();
      if (keepGeneratedMap(drafts, outcome.value, id)) route(withBase(`/mapas/${id}`));
      else setNotice({ kind: 'failed', text: NOT_KEPT_MESSAGE });
    },
    cancel() {
      run.cancel();
      setWorking(null);
      setNotice({ kind: 'cancelled', text: CANCELLED_MESSAGE });
    },
  };
}
