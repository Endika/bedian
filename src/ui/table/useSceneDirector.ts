import { useRef, useState } from 'preact/hooks';
import type { BoardSummary } from '../../application/board/BoardGateway';
import { NEXT_WITHOUT_PLACE_MESSAGE } from '../../application/campaign/play/playMessages';
import { prepareEncounter } from '../../application/campaign/play/prepareEncounter';
import {
  type BarPlace,
  groupSceneId,
  nextStop,
  type PickerScene,
  type SceneBar,
  sceneBar,
  scenePicker,
} from '../../application/campaign/play/sceneBar';
import { monstersOrNone, placeEncounters, travel } from '../../application/campaign/play/travel';
import { castOfScene } from '../../domain/campaign/dossier/castOf';
import type { GmMode } from '../../domain/campaign/tableSettings';
import { useMapShelf } from '../campaign/dossier/useMapShelf';
import { useLoad } from '../pages/compendium/useLoad';
import { useServices } from '../services/ServicesProvider';

type Options = {
  campaignId: string;
  gmMode: GmMode | null;
  boards: readonly BoardSummary[];
  onArrived(boardId: string): void;
};

export type SceneDirector = {
  bar: SceneBar;
  scenes: readonly PickerScene[];
  /** The group has a scene: the adventure is under way. */
  started: boolean;
  /** Null when there is no next scene. */
  goNext: (() => Promise<void>) | null;
  goTo(scene: { id: string }, place: BarPlace): Promise<void>;
  prepare(place: BarPlace, encounterId: string): Promise<void>;
  pending: boolean;
  message: string;
};

/** Null until read, and when there is nothing to direct. Only for the game master: the title of a scene is never sent to a player. */
export function useSceneDirector({
  campaignId,
  gmMode,
  boards,
  onArrived,
}: Options): SceneDirector | null {
  const { dossiers, board, compendium } = useServices();
  const library = useMapShelf();
  const { state } = useLoad(async () => {
    const stored = await dossiers.load(campaignId);
    const current = await dossiers.currentScene(campaignId);
    return {
      dossier: stored.ok ? (stored.value?.dossier ?? null) : null,
      current: current.ok ? current.value : null,
    };
  }, [dossiers, campaignId]);
  const [moved, setMoved] = useState<{ id: string } | null>(null);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const running = useRef(false);

  if (state.status !== 'ready' || state.data.dossier === null || library.shelf.status !== 'ready') {
    return null;
  }
  const { dossier } = state.data;
  const currentId = moved ? moved.id : state.data.current;
  const activeBoard = boards.find(({ active }) => active);
  const activeMapId = activeBoard?.sourceMapId ?? null;
  const bar = sceneBar(
    dossier,
    library.shelf.maps,
    null,
    currentId,
    activeMapId,
    activeBoard?.name ?? null,
  );
  if (bar === null) return null;
  const scenes = scenePicker(
    dossier,
    library.shelf.maps,
    groupSceneId(dossier, currentId, activeMapId),
  );

  const exclusive = async (task: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setPending(true);
    try {
      await task();
    } finally {
      running.current = false;
      setPending(false);
    }
  };

  const goTo = (scene: { id: string }, place: BarPlace) =>
    exclusive(async () => {
      setMessage('');
      const outcome = await travel(
        { board, dossiers },
        campaignId,
        {
          sceneId: scene.id,
          mapId: place.mapId,
          placeName: place.name,
          encounters: place.encounters,
          people: castOfScene(dossier, scene.id),
        },
        { gmMode, monsters: gmMode === 'ia' ? await monstersOrNone(compendium) : [] },
      );
      if (outcome.noted) setMoved({ id: scene.id });
      setMessage(outcome.message);
      if (outcome.arrival) onArrived(outcome.arrival.boardId);
    });

  const prepare = (place: BarPlace, encounterId: string) =>
    exclusive(async () => {
      setMessage('');
      const prepared = await prepareEncounter(
        board,
        campaignId,
        placeEncounters(
          { mapId: place.mapId, placeName: place.name },
          place.encounters.filter(({ id }) => id === encounterId),
          [],
        ),
        await monstersOrNone(compendium),
      );
      setMessage(prepared.message);
    });

  const next = nextStop(scenes, bar.number);
  const goNext = next
    ? async () => {
        if (next.place) await goTo(next.scene, next.place);
        else setMessage(NEXT_WITHOUT_PLACE_MESSAGE);
      }
    : null;

  return { bar, scenes, started: currentId !== null, goNext, goTo, prepare, pending, message };
}
