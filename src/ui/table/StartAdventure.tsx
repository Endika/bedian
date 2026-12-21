import { useState } from 'preact/hooks';
import { startAdventure } from '../../application/campaign/play/startAdventure';
import { monstersOrNone, travel } from '../../application/campaign/play/travel';
import { useMapShelf } from '../campaign/dossier/useMapShelf';
import { useLoad } from '../pages/compendium/useLoad';
import { useServices } from '../services/ServicesProvider';
import './quickStart.css';

type Props = {
  campaignId: string;
  /** The table was taken to this board. */
  onArrived(boardId: string): void;
};

/**
 * The card that begins an adventure the AI runs: until the party has a scene, one click takes the table to
 * the first one and has the narrator open the story. It names no scene, so nothing is given away.
 */
export function StartAdventure({ campaignId, onArrived }: Props) {
  const { board, dossiers, compendium, gm } = useServices();
  const library = useMapShelf();
  const { state } = useLoad(() => dossiers.currentScene(campaignId), [dossiers, campaignId]);
  const [status, setStatus] = useState('');
  const [failed, setFailed] = useState(false);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const started = state.status === 'ready' && state.data.ok && state.data.value === null;
  if (!started || done || library.shelf.status !== 'ready') return null;
  const { maps } = library.shelf;

  const begin = async () => {
    setBusy(true);
    setFailed(false);
    const outcome = await startAdventure(
      {
        dossiers,
        gm,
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
    setFailed(true);
    setStatus(outcome.message);
  };

  return (
    <section class="quick-start" aria-labelledby="start-adventure-title">
      <h2 id="start-adventure-title">Empezar la aventura</h2>
      <p class="form-note">
        Llevaremos a tu grupo al primer mapa y el máster contará cómo empieza todo.
      </p>
      <div class="dossier-actions">
        <button type="button" class="button" disabled={busy} onClick={() => void begin()}>
          {failed ? 'Probar otra vez' : 'Empezar la aventura'}
        </button>
      </div>
      <p class={failed ? 'form-error' : 'form-note'} role="status">
        {status}
      </p>
    </section>
  );
}
