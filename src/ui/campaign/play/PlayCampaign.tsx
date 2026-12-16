import { useMemo, useRef, useState } from 'preact/hooks';
import { blankMap } from '../../../application/board/editor/blankMap';
import { mapErrorMessage } from '../../../application/board/messages';
import { libraryFullMessage } from '../../../application/campaign/dossier/placeMap';
import { placeRequest } from '../../../application/campaign/dossier/placeRequest';
import { MAP_WORKING_MESSAGE } from '../../../application/campaign/dossier/writerMessages';
import { bringGroupToScene } from '../../../application/campaign/play/bringGroup';
import { linkSceneMap, withImprovisedScene } from '../../../application/campaign/play/linkSceneMap';
import {
  NO_SCENES_MESSAGE,
  SCENE_ADDED_MESSAGE,
} from '../../../application/campaign/play/playMessages';
import { saveScenes } from '../../../application/campaign/play/saveScenes';
import { type SceneCard, sceneCards } from '../../../application/campaign/play/sceneCards';
import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import { useServices } from '../../services/ServicesProvider';
import { MapGenerationNotice } from '../dossier/MapGenerationNotice';
import { useMapGeneration } from '../dossier/useMapGeneration';
import { useMapShelf } from '../dossier/useMapShelf';
import { type ImprovisedMap, ImprovisedScene } from './ImprovisedScene';
import { SceneCardView } from './SceneCardView';
import '../dossier/dossier.css';
import './play.css';

const BASIC_COLUMNS = 20;
const BASIC_ROWS = 15;

/** A card whose button to bring the group is there: its map is in the library. */
type LinkedCard = SceneCard & { map: { kind: 'linked' } };

type Props = {
  campaignId: string;
  stored: Dossier;
  version: number;
  currentSceneId: string | null;
};

/** The scenes of a campaign as cards: take the table to one, give it a map, or make one up. */
export function PlayCampaign({ campaignId, stored, version: firstVersion, currentSceneId }: Props) {
  const { board, dossiers, maps } = useServices();
  const library = useMapShelf();
  const [dossier, setDossier] = useState(stored);
  const [current, setCurrent] = useState(currentSceneId);
  const [pending, setPending] = useState(false);
  const running = useRef(false);
  const [message, setMessage] = useState('');
  const [bringing, setBringing] = useState<string | null>(null);
  const [drawingScene, setDrawingScene] = useState<string | null>(null);
  const held = useRef({ dossier, version: firstVersion });
  held.current.dossier = dossier;
  const drawing = useRef<string | null>(null);

  const keep = async (next: Dossier): Promise<boolean> => {
    const saved = await saveScenes(dossiers, campaignId, next, held.current.version);
    if (!saved.ok) {
      setMessage(saved.message);
      return false;
    }
    held.current = { dossier: next, version: saved.version };
    setDossier(next);
    return true;
  };

  /** Runs one task at a time: a second click before the screen has caught up with the first does nothing. */
  const exclusive = async <T,>(task: () => Promise<T>, otherwise: T): Promise<T> => {
    if (running.current) return otherwise;
    running.current = true;
    setPending(true);
    try {
      return await task();
    } finally {
      running.current = false;
      setPending(false);
    }
  };

  const generation = useMapGeneration(campaignId, library.shelf, {
    onMade: async (placeId, map) => {
      library.added(map);
      await exclusive(
        () => keep(linkSceneMap(held.current.dossier, drawing.current as string, placeId, map.id)),
        false,
      );
    },
    onStray: library.added,
  });

  const busy = pending || generation.working !== null || generation.unsaved;
  const cards = useMemo(
    () =>
      library.shelf.status === 'ready' ? sceneCards(dossier, library.shelf.maps, current) : null,
    [dossier, library.shelf, current],
  );

  const generate = (card: SceneCard) => {
    const request = placeRequest({
      name: card.place?.name ?? card.title,
      description: card.place?.description || card.summary,
    }) as string;
    setMessage('');
    drawing.current = card.id;
    setDrawingScene(card.id);
    void generation.ask(
      card.place?.id ?? crypto.randomUUID(),
      request,
      card.place?.name ?? card.title,
    );
  };

  const basicMap = async (name: string): Promise<string | null> => {
    const full = await libraryFullMessage(library.shelf, maps);
    if (full !== null) {
      setMessage(full);
      return null;
    }
    const id = crypto.randomUUID();
    const made = await maps.create({ id, name, map: blankMap(BASIC_COLUMNS, BASIC_ROWS) });
    if (!made.ok) {
      setMessage(mapErrorMessage(made.error));
      return null;
    }
    library.added({
      id,
      name,
      width: BASIC_COLUMNS,
      height: BASIC_ROWS,
      updatedAt: made.value.updatedAt,
    });
    return id;
  };

  const basic = (card: SceneCard) =>
    exclusive(async () => {
      setMessage('');
      const mapId = await basicMap(card.place?.name ?? card.title);
      if (mapId !== null) {
        await keep(
          linkSceneMap(held.current.dossier, card.id, card.place?.id ?? crypto.randomUUID(), mapId),
        );
      }
    }, undefined);

  const bring = (card: LinkedCard) =>
    exclusive(async () => {
      setBringing(card.id);
      setMessage('');
      const outcome = await bringGroupToScene(
        { board, dossiers },
        campaignId,
        card.id,
        card.map.map.id,
      );
      if (outcome.ok) setCurrent(card.id);
      setMessage(outcome.message);
      setBringing(null);
    }, undefined);

  const improvise = (name: string, choice: ImprovisedMap): Promise<boolean> =>
    exclusive(async () => {
      setMessage('');
      const mapId =
        choice.kind === 'basic'
          ? await basicMap(name)
          : choice.kind === 'library'
            ? choice.mapId
            : null;
      if (choice.kind === 'basic' && mapId === null) return false;
      const made = await keep(
        withImprovisedScene(held.current.dossier, {
          sceneId: crypto.randomUUID(),
          placeId: crypto.randomUUID(),
          name,
          mapId,
        }),
      );
      if (made) setMessage(SCENE_ADDED_MESSAGE);
      return made;
    }, false);

  return (
    <>
      <div aria-live="polite">
        {generation.working !== null ? <p class="form-note">{MAP_WORKING_MESSAGE}</p> : null}
        {message ? <p class="panel">{message}</p> : null}
      </div>
      <MapGenerationNotice
        working={generation.working !== null}
        seconds={generation.seconds}
        notice={generation.notice}
        unsaved={generation.unsaved}
        onCancel={generation.cancel}
        onRetry={() => void generation.retrySave()}
        onDiscard={generation.discard}
      />
      {cards === null ? (
        <p class="panel" role="status">
          {library.shelf.status === 'failed' ? library.shelf.message : 'Abriendo tu mapoteca…'}
        </p>
      ) : cards.length === 0 ? (
        <p class="panel">{NO_SCENES_MESSAGE}</p>
      ) : (
        <ol class="play-cards">
          {cards.map((card) => (
            <SceneCardView
              key={card.id}
              card={card}
              busy={busy}
              doing={
                bringing === card.id
                  ? 'bring'
                  : generation.working !== null && drawingScene === card.id
                    ? 'draw'
                    : null
              }
              onBring={() => void bring(card as LinkedCard)}
              onGenerate={() => generate(card)}
              onBasic={() => void basic(card)}
            />
          ))}
        </ol>
      )}
      <ImprovisedScene
        maps={library.shelf.status === 'ready' ? library.shelf.maps : []}
        busy={busy}
        onMake={improvise}
      />
    </>
  );
}
