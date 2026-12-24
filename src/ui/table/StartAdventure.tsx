import { useState } from 'preact/hooks';
import { startAdventure } from '../../application/campaign/play/startAdventure';
import { monstersOrNone, travel } from '../../application/campaign/play/travel';
import { storyBegun } from '../../application/gamelog/storyBegun';
import { withBase } from '../../application/navigation/paths';
import type { DossierPlace } from '../../domain/campaign/dossier/Dossier';
import { useMapShelf } from '../campaign/dossier/useMapShelf';
import type { GameLogView } from '../chat/useGameLog';
import { useLoad } from '../pages/compendium/useLoad';
import { useServices } from '../services/ServicesProvider';
import { MapChoices } from './MapWanted';
import './quickStart.css';

type Props = {
  campaignId: string;
  /** What has been told and said at the table. */
  log: Pick<GameLogView, 'events' | 'loaded' | 'loadOlder'>;
  /** Whether the seats are known and no character sits at any. */
  nobody: boolean;
  /** The table was taken to this board. */
  onArrived(boardId: string): void;
};

/**
 * The card that begins an adventure the AI runs: until the story opens, one click takes the table to the
 * first scene, unless it is already at one, and has the narrator open it. It names no scene, so nothing is
 * given away.
 */
export function StartAdventure({ campaignId, log, nobody, onArrived }: Props) {
  const { board, dossiers, compendium, gm, sessions } = useServices();
  const library = useMapShelf();
  const { state } = useLoad(() => dossiers.currentScene(campaignId), [dossiers, campaignId]);
  const [status, setStatus] = useState('');
  const [failed, setFailed] = useState(false);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mapless, setMapless] = useState<DossierPlace | null>(null);

  if (state.status !== 'ready' || !state.data.ok) return null;
  const arrived = state.data.value !== null;
  // A table that is at no scene may still be in the middle of the story: at a place that no scene holds.
  const unopened = log.loaded && !storyBegun(log.events) && !(arrived && log.loadOlder !== null);
  if (!unopened || done || library.shelf.status !== 'ready') return null;
  const { maps } = library.shelf;

  const begin = async () => {
    setBusy(true);
    setFailed(false);
    const outcome = await startAdventure(
      {
        dossiers,
        gm,
        sessions,
        travel: async (trip) =>
          travel({ board, dossiers }, campaignId, trip, {
            gmMode: 'ia',
            monsters: await monstersOrNone(compendium),
          }),
        progress: setStatus,
      },
      campaignId,
      maps,
    );
    setBusy(false);
    if (outcome.boardId) onArrived(outcome.boardId);
    if (outcome.ok) {
      setDone(true);
      return;
    }
    if (outcome.mapless) {
      setStatus('');
      setMapless(outcome.mapless);
      return;
    }
    setFailed(true);
    setStatus(outcome.message);
  };

  if (mapless)
    return (
      <MapChoices
        campaignId={campaignId}
        gmMode="ia"
        place={mapless}
        library={library}
        note="La aventura empieza ahí, pero ese lugar aún no tiene mapa. Elige uno y el máster contará cómo empieza todo."
        onArrived={(boardId) => {
          if (boardId !== null) onArrived(boardId);
          setMapless(null);
          void begin();
        }}
        onClose={() => setMapless(null)}
      />
    );
  return (
    <section class="quick-start" aria-labelledby="start-adventure-title">
      <h2 id="start-adventure-title">Empezar la aventura</h2>
      <p class="form-note">
        {arrived
          ? 'Tu grupo ya está en su sitio: falta que el máster cuente cómo empieza todo.'
          : 'Llevaremos a tu grupo al primer mapa y el máster contará cómo empieza todo.'}
      </p>
      {nobody ? (
        <p class="form-note">
          Aún no hay ningún personaje en la mesa. Sin uno no tendréis ficha en el mapa ni tiradas
          propias: elígelo o créalo en «Plazas».
        </p>
      ) : null}
      <div class="dossier-actions">
        {nobody ? (
          <a class="cta" href={withBase(`/campanas/${campaignId}`)}>
            Elegir personajes
          </a>
        ) : null}
        <button
          type="button"
          class={nobody ? 'button button-quiet' : 'button'}
          disabled={busy}
          onClick={() => void begin()}
        >
          {failed ? 'Probar otra vez' : 'Empezar la aventura'}
        </button>
      </div>
      <p class={failed ? 'form-error' : 'form-note'} role="status">
        {status}
      </p>
    </section>
  );
}
