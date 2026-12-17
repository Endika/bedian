import { useEffect, useState } from 'preact/hooks';
import type { MapSummary } from '../../../application/board/MapRepository';
import { mapErrorMessage } from '../../../application/board/messages';
import type { Shelf } from '../../../application/campaign/dossier/placeMap';
import { useServices } from '../../services/ServicesProvider';

/** Reads the names and sizes of the map library once, and again on request; the data of the maps is never read here. */
export function useMapShelf() {
  const { maps } = useServices();
  const [shelf, setShelf] = useState<Shelf>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    maps.outline().then(
      (result) => {
        if (!current) return;
        setShelf(
          result.ok
            ? { status: 'ready', maps: result.value.maps, total: result.value.total }
            : { status: 'failed', message: mapErrorMessage(result.error) },
        );
      },
      () => {
        if (current) setShelf({ status: 'failed', message: mapErrorMessage('unknown') });
      },
    );
    return () => {
      current = false;
    };
  }, [maps, attempt]);

  return {
    shelf,
    retry() {
      setShelf({ status: 'loading' });
      setAttempt((count) => count + 1);
    },
    /** A map made just now is on the shelf at once, with no new read of the library. */
    added(map: MapSummary) {
      setShelf((now) =>
        now.status === 'ready'
          ? { status: 'ready', maps: [...now.maps, map], total: now.total + 1 }
          : now,
      );
    },
    /** A map taken out of the library, such as one made for a task that then failed, leaves the shelf at once. */
    removed(mapId: string) {
      setShelf((now) =>
        now.status === 'ready'
          ? {
              status: 'ready',
              maps: now.maps.filter((map) => map.id !== mapId),
              total: Math.max(0, now.total - 1),
            }
          : now,
      );
    },
  };
}
