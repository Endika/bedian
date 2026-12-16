import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { MapSummary } from '../../../application/board/MapRepository';
import { mapErrorMessage } from '../../../application/board/messages';
import { libraryFullMessage } from '../../../application/campaign/dossier/placeMap';
import { mapWriterErrorMessage } from '../../../application/campaign/dossier/writerMessages';
import { createWriterRun } from '../../../application/campaign/writerRun';
import { useServices } from '../../services/ServicesProvider';

export const CANCELLED_MESSAGE =
  'Has cancelado la espera. La IA puede seguir trabajando en el servidor, y su respuesta se descarta.';

export type MapNotice = { kind: 'failed' | 'cancelled'; text: string };

/**
 * Asks the AI for the map of a place and, when it arrives, keeps it in the map library and says which
 * map it is. One request at a time; the person may stop waiting. Nothing is asked when the library is
 * full, so that a map that would not fit is never paid for.
 */
export function useMapGeneration(
  campaignId: string,
  onMade: (placeId: string, map: MapSummary) => void,
) {
  const { writer, maps } = useServices();
  const run = useMemo(
    () => createWriterRun((request: string) => writer.draftMap({ campaignId, request })),
    [writer, campaignId],
  );
  const [working, setWorking] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [notice, setNotice] = useState<MapNotice | null>(null);
  const checking = useRef(false);

  useEffect(() => () => run.cancel(), [run]);

  useEffect(() => {
    if (working === null) return;
    const timer = setInterval(() => setSeconds((now) => now + 1), 1000);
    return () => clearInterval(timer);
  }, [working]);

  const fail = (text: string) => {
    setWorking(null);
    setNotice({ kind: 'failed', text });
  };

  return {
    /** The id of the place being drawn, if there is one. */
    working,
    seconds,
    notice,
    say: (text: string) => setNotice({ kind: 'failed', text }),
    async ask(placeId: string, request: string) {
      if (run.busy || checking.current) return;
      checking.current = true;
      setNotice(null);
      setSeconds(0);
      setWorking(placeId);
      const full = await libraryFullMessage(maps);
      if (!checking.current) return;
      checking.current = false;
      if (full !== null) return fail(full);
      const outcome = await run.start(request);
      if (outcome === null || outcome.kind === 'ignored') return;
      if (outcome.kind === 'failed') return fail(mapWriterErrorMessage(outcome.failure));
      const { name, map } = outcome.value;
      const id = crypto.randomUUID();
      const stored = await maps.create({ id, name, map });
      if (!stored.ok) return fail(mapErrorMessage(stored.error));
      setWorking(null);
      onMade(placeId, {
        id,
        name,
        width: map.width,
        height: map.height,
        updatedAt: stored.value.updatedAt,
      });
    },
    cancel() {
      checking.current = false;
      run.cancel();
      setWorking(null);
      setNotice({ kind: 'cancelled', text: CANCELLED_MESSAGE });
    },
  };
}
