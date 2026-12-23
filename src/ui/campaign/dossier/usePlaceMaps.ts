import type { ComponentProps } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { UNKNOWN_MESSAGE } from '../../../application/auth/messages';
import { goToPlace } from '../../../application/board/goToPlace';
import type { EditorAction } from '../../../application/campaign/dossier/dossierEditor';
import {
  madeMessage,
  orphanMapMessage,
  pickedMessage,
  UNSAVED_BLOCKS_MESSAGE,
  unlinkedMessage,
} from '../../../application/campaign/dossier/placeMapMessages';
import { placeRequest } from '../../../application/campaign/dossier/placeRequest';
import type { Dossier, DossierPlace } from '../../../domain/campaign/dossier/Dossier';
import { useServices } from '../../services/ServicesProvider';
import type { Desk } from './desk';
import type { PlaceEditor } from './PlaceEditor';
import { mapButtonId } from './PlaceMap';
import { fieldId } from './sections';
import { useMapGeneration } from './useMapGeneration';
import { useMapShelf } from './useMapShelf';

const NO_PLACE_MESSAGE = 'Ponle un nombre o una descripción al lugar antes de pedir su mapa.';

type Options = Pick<Desk, 'draft' | 'announce' | 'focusOn'> & {
  campaignId: string;
  /** Changes the dossier even while it is being saved: a map may arrive at any moment. */
  dispatch(action: EditorAction): void;
};

type MapProps = ComponentProps<typeof PlaceEditor>['map'];

/** The maps of the places: drawn by the AI, picked from the library or taken to the table. */
export function usePlaceMaps({ campaignId, draft, dispatch, announce, focusOn }: Options) {
  const { board } = useServices();
  const library = useMapShelf();
  const [going, setGoing] = useState(false);
  const goingNow = useRef(false);
  /** The editor where the map was last asked for (one request at a time): the same place can be open in its scene and in Lugares. */
  const drawnIn = useRef('');
  const draftNow = useRef<Dossier>(draft);
  draftNow.current = draft;
  const generation = useMapGeneration(campaignId, library.shelf, {
    onMade: (placeId, map) => {
      library.added(map);
      if (!draftNow.current.places.some((place) => place.id === placeId)) {
        announce(orphanMapMessage(map.name));
        return;
      }
      dispatch({ type: 'set-place-map', id: placeId, mapId: map.id });
      announce(madeMessage(map.name));
      focusOn(mapButtonId('open', drawnIn.current));
    },
    onStray: library.added,
  });

  const goTo = async (mapId: string, idKey: string) => {
    if (goingNow.current) return;
    goingNow.current = true;
    setGoing(true);
    try {
      announce((await goToPlace(board, campaignId, mapId)).message);
    } catch {
      announce(UNKNOWN_MESSAGE);
    } finally {
      goingNow.current = false;
      setGoing(false);
      focusOn(mapButtonId('go', idKey));
    }
  };

  const draw = (place: DossierPlace, idKey: string) => {
    if (generation.working !== null) return;
    if (generation.unsaved) {
      generation.say(UNSAVED_BLOCKS_MESSAGE);
      return;
    }
    const request = placeRequest(place);
    if (request === null) {
      generation.say(NO_PLACE_MESSAGE);
      focusOn(fieldId('name', idKey));
      return;
    }
    drawnIn.current = idKey;
    void generation.ask(place.id, request, place.name.trim());
  };

  return {
    generation,
    /** The map of a place in one of its editors, `idKey` telling which. */
    mapOf: (place: DossierPlace, idKey: string, change: Desk['change']): MapProps => ({
      campaignId,
      shelf: library.shelf,
      going,
      drawing: generation.working === place.id,
      drawingAny: generation.working !== null || generation.unsaved,
      onGo: () => void goTo(place.mapId as string, idKey),
      onGenerate: () => draw(place, idKey),
      onRetry: library.retry,
      onPick: (map) => {
        change({ type: 'set-place-map', id: place.id, mapId: map.id });
        announce(pickedMessage(map.name));
        focusOn(mapButtonId('open', idKey));
      },
      onUnlink: () => {
        change({ type: 'set-place-map', id: place.id, mapId: null });
        announce(unlinkedMessage);
        focusOn(mapButtonId('choose', idKey));
      },
    }),
  };
}
