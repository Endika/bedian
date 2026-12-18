import { useEffect, useRef, useState } from 'preact/hooks';
import type { BoardSummary } from '../../application/board/BoardGateway';
import { prepareEncounter } from '../../application/campaign/play/prepareEncounter';
import {
  type BarPlace,
  groupSceneId,
  type PickerScene,
  sceneBar,
  scenePicker,
} from '../../application/campaign/play/sceneBar';
import { monstersOrNone, placeEncounters, travel } from '../../application/campaign/play/travel';
import type { GmMode } from '../../domain/campaign/tableSettings';
import { focusField } from '../auth/focusField';
import { useMapShelf } from '../campaign/dossier/useMapShelf';
import { useLoad } from '../pages/compendium/useLoad';
import { useServices } from '../services/ServicesProvider';
import { ScenePicker } from './ScenePicker';
import './sceneBar.css';

export const NO_PLACES_MESSAGE =
  'Esta escena no tiene lugares con mapa. Dibújalos en «Gestionar la partida».';

type Props = {
  campaignId: string;
  gmMode: GmMode | null;
  /** The boards of the table, to know which map it is on. */
  boards: readonly BoardSummary[];
  /** The table went to this board with the group. */
  onArrived(boardId: string): void;
};

/**
 * What the game master directs from the table: where the group is, the scene open, those next to it, the
 * places of the scene to take the group to, and the encounters of the place it is on. Only the game master
 * has it: the title of a scene is never sent to a player.
 */
export function SceneBar({ campaignId, gmMode, boards, onArrived }: Props) {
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
  const [open, setOpen] = useState<string | null>(null);
  const [moved, setMoved] = useState<{ id: string } | null>(null);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [listing, setListing] = useState(false);
  const listButton = useRef<HTMLButtonElement>(null);
  const running = useRef(false);
  const menu = useRef<HTMLDetailsElement>(null);
  const [focus, setFocus] = useState<{ id: string } | null>(null);

  useEffect(() => {
    if (focus) focusField(focus.id);
  }, [focus]);

  if (state.status !== 'ready' || state.data.dossier === null || library.shelf.status !== 'ready') {
    return null;
  }
  const currentId = moved ? moved.id : state.data.current;
  const activeBoard = boards.find(({ active }) => active);
  const activeMapId = activeBoard?.sourceMapId ?? null;
  const bar = sceneBar(
    state.data.dossier,
    library.shelf.maps,
    open,
    currentId,
    activeMapId,
    activeBoard?.name ?? null,
  );
  if (bar === null) return null;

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

  const step = (to: string, other: string) => {
    setOpen(to);
    setMessage('');
    setFocus({ id: other });
  };

  const closeList = () => {
    setListing(false);
    listButton.current?.focus();
  };

  const go = (scene: { id: string }, place: BarPlace) =>
    exclusive(async () => {
      (menu.current as HTMLDetailsElement).open = false;
      setListing(false);
      setOpen(scene.id);
      setMessage('');
      const outcome = await travel(
        { board, dossiers },
        campaignId,
        {
          sceneId: scene.id,
          mapId: place.mapId,
          placeName: place.name,
          encounters: place.encounters,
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
        ),
        await monstersOrNone(compendium),
      );
      setMessage(prepared.message);
    });

  return (
    <section class="scene-bar" aria-label="Escena de la partida">
      {bar.here || bar.group === null ? null : (
        <p class="scene-bar-group">El grupo está en: {bar.group}</p>
      )}
      <p class="scene-bar-title">
        {bar.here ? null : <span class="scene-bar-viewing">Estás viendo:</span>}
        <span class="scene-bar-number">
          Escena {bar.number} de {bar.total}
        </span>
        <span class="scene-bar-name">{bar.title}</span>
        {bar.here ? <span class="scene-bar-here">El grupo está aquí</span> : null}
      </p>
      <div class="scene-bar-actions">
        <button
          id="scene-bar-previous"
          type="button"
          class="button button-quiet"
          disabled={bar.previousId === null || pending}
          onClick={() => step(bar.previousId as string, 'scene-bar-next')}
        >
          Anterior
        </button>
        <button
          id="scene-bar-next"
          type="button"
          class="button button-quiet"
          disabled={bar.nextId === null || pending}
          onClick={() => step(bar.nextId as string, 'scene-bar-previous')}
        >
          Siguiente
        </button>
        <button
          ref={listButton}
          type="button"
          class="button button-quiet"
          aria-expanded={listing}
          onClick={() => setListing(!listing)}
        >
          Escenas
        </button>
        <details class="scene-bar-menu" ref={menu}>
          <summary class="button button-quiet">Ir a lugar…</summary>
          {bar.places.length === 0 ? (
            <p class="form-note">{NO_PLACES_MESSAGE}</p>
          ) : (
            <ul>
              {bar.places.map((place) => (
                <li key={place.id}>
                  <button type="button" disabled={pending} onClick={() => void go(bar, place)}>
                    {place.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </details>
        {bar.at
          ? bar.encounters.map((encounter) => (
              <button
                key={encounter.id}
                type="button"
                class="button button-quiet"
                disabled={pending}
                onClick={() => void prepare(bar.at as BarPlace, encounter.id)}
              >
                Preparar el encuentro
                <span class={bar.encounters.length > 1 ? undefined : 'visually-hidden'}>
                  : {encounter.title}
                </span>
              </button>
            ))
          : null}
      </div>
      <p class="form-note scene-bar-message" role="status">
        {message}
      </p>
      {listing ? (
        <ScenePicker
          campaignId={campaignId}
          scenes={scenePicker(
            state.data.dossier,
            library.shelf.maps,
            groupSceneId(state.data.dossier, currentId, activeMapId),
          )}
          busy={pending}
          onGo={(scene: PickerScene, place) => void go(scene, place)}
          onClose={closeList}
        />
      ) : null}
    </section>
  );
}
