import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { MapSummary } from '../../../application/board/MapRepository';
import { mapErrorMessage } from '../../../application/board/messages';
import type { GeneratedMap } from '../../../application/campaign/dossier/CampaignWriter';
import { hiddenMessage } from '../../../application/campaign/dossier/hiddenMessage';
import { libraryFullMessage, type Shelf } from '../../../application/campaign/dossier/placeMap';
import {
  cancelledButKeptMessage,
  unsavedMapMessage,
} from '../../../application/campaign/dossier/placeMapMessages';
import { mapWriterErrorMessage } from '../../../application/campaign/dossier/writerMessages';
import { createWriterRun } from '../../../application/campaign/writerRun';
import { useServices } from '../../services/ServicesProvider';

export const CANCELLED_MESSAGE =
  'Has cancelado la espera. La IA puede seguir trabajando en el servidor, y su respuesta se descarta.';

/** Why the screen has something to say about a map: it failed, the wait was cancelled, or it is drawn and this is what it hides. */
export type MapNotice = { kind: 'failed' | 'cancelled' | 'hidden'; text: string };

/** A map the AI drew that the library has not kept yet. */
type Unsaved = {
  placeId: string;
  placeName: string;
  id: string;
  generated: GeneratedMap;
  /** The map was asked to have traps and secrets, so the screen says how many it has. */
  secrets: boolean;
};

type Handlers = {
  /** The map is in the library: it belongs to `placeId`. */
  onMade(placeId: string, map: MapSummary): void;
  /** The map is in the library but nobody is waiting for it any more. */
  onStray(map: MapSummary): void;
};

/**
 * Asks the AI for the map of a place and, when it arrives, keeps it in the map library and says which
 * map it is. One request at a time; the person may stop waiting. Nothing is asked when the library is
 * full, so that a map that would not fit is never paid for, and a map that was drawn but could not
 * be kept stays here to try again.
 */
export function useMapGeneration(campaignId: string, shelf: Shelf, { onMade, onStray }: Handlers) {
  const { writer, maps } = useServices();
  const run = useMemo(
    () =>
      createWriterRun((input: { request: string; secrets: boolean; arriving: boolean }) =>
        writer.draftMap({ campaignId, ...input }),
      ),
    [writer, campaignId],
  );
  const [working, setWorking] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [notice, setNotice] = useState<MapNotice | null>(null);
  const [unsaved, setUnsaved] = useState<Unsaved | null>(null);
  /** The call in charge of the screen; a call that is no longer it has been cancelled and must change nothing. */
  const current = useRef<object | null>(null);

  useEffect(
    () => () => {
      current.current = null;
      run.cancel();
    },
    [run],
  );

  useEffect(() => {
    if (working === null) return;
    const timer = setInterval(() => setSeconds((now) => now + 1), 1000);
    return () => clearInterval(timer);
  }, [working]);

  const begin = (placeId: string): object => {
    const mine = {};
    current.current = mine;
    setNotice(null);
    setUnsaved(null);
    setSeconds(0);
    setWorking(placeId);
    return mine;
  };

  /** Frees the screen if `mine` still has it. */
  const end = (mine: object, text: string | null): boolean => {
    if (current.current !== mine) return false;
    current.current = null;
    setWorking(null);
    if (text !== null) setNotice({ kind: 'failed', text });
    return true;
  };

  const keep = async (mine: object, pending: Unsaved) => {
    const { name, map } = pending.generated;
    const stored = await maps.create({ id: pending.id, name, map });
    if (!stored.ok) {
      if (end(mine, unsavedMapMessage(pending.placeName, mapErrorMessage(stored.error))))
        setUnsaved(pending);
      return;
    }
    const saved: MapSummary = {
      id: pending.id,
      name,
      width: map.width,
      height: map.height,
      updatedAt: stored.value.updatedAt,
    };
    if (end(mine, null)) {
      onMade(pending.placeId, saved);
      if (pending.secrets) setNotice({ kind: 'hidden', text: hiddenMessage(map) });
      return;
    }
    if (current.current === null) {
      setNotice({ kind: 'cancelled', text: cancelledButKeptMessage(name) });
    }
    onStray(saved);
  };

  const guarded = async (mine: object, task: () => Promise<void>) => {
    try {
      await task();
    } catch {
      end(mine, mapWriterErrorMessage({ ok: false, error: 'unknown' }));
    }
  };

  return {
    /** The id of the place being drawn, if there is one. */
    working,
    seconds,
    notice,
    /** Whether a map was drawn that the library has not kept. */
    unsaved: unsaved !== null,
    say: (text: string) => setNotice({ kind: 'failed', text }),
    /** With `arriving` the party is about to go to the place from where it stands. */
    async ask(
      placeId: string,
      request: string,
      placeName: string,
      { secrets = false, arriving = false } = {},
    ) {
      if (current.current !== null || unsaved !== null) return;
      const mine = begin(placeId);
      await guarded(mine, async () => {
        const full = await libraryFullMessage(shelf, maps);
        if (current.current !== mine) return;
        if (full !== null) {
          end(mine, full);
          return;
        }
        const outcome = await run.start({ request, secrets, arriving });
        if (outcome === null || outcome.kind === 'ignored') return;
        if (outcome.kind === 'failed') {
          end(mine, mapWriterErrorMessage(outcome.failure));
          return;
        }
        await keep(mine, {
          placeId,
          placeName,
          id: crypto.randomUUID(),
          generated: outcome.value,
          secrets,
        });
      });
    },
    async retrySave() {
      if (current.current !== null || unsaved === null) return;
      const mine = begin(unsaved.placeId);
      await guarded(mine, () => keep(mine, unsaved));
    },
    /** Gives up the map that was drawn and could not be kept. */
    discard() {
      setUnsaved(null);
      setNotice(null);
    },
    cancel() {
      current.current = null;
      run.cancel();
      setWorking(null);
      setNotice({ kind: 'cancelled', text: CANCELLED_MESSAGE });
    },
  };
}
