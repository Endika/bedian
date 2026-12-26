import { useState } from 'preact/hooks';
import {
  QUICK_MAP_COLUMNS,
  QUICK_MAP_ROWS,
  type QuickStartOutcome,
  startOnBlankMap,
  startOnMap,
} from '../../application/campaign/play/quickStart';
import { withBase } from '../../application/navigation/paths';
import { useMapShelf } from '../campaign/dossier/useMapShelf';
import { useServices } from '../services/ServicesProvider';
import './quickStart.css';

type Props = {
  campaignId: string;
  /** The table is on this board now. */
  onStarted(boardId: string): void;
};

/** The quick game's table before it has a board: pick a map, then put the characters on it. */
export function QuickStart({ campaignId, onStarted }: Props) {
  const { board, maps } = useServices();
  const library = useMapShelf();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');

  const start = async (task: () => Promise<QuickStartOutcome>) => {
    if (pending) return;
    setPending(true);
    setMessage('');
    const outcome = await task();
    setPending(false);
    if (!outcome.ok) {
      setMessage(outcome.message);
      return;
    }
    if (outcome.made) library.added(outcome.made);
    onStarted(outcome.boardId);
  };

  const owned = library.shelf.status === 'ready' ? library.shelf.maps : [];
  return (
    <section class="quick-start" aria-labelledby="quick-start-title">
      <h2 id="quick-start-title">Empieza la partida</h2>
      <ol class="quick-start-steps">
        <li>
          <h3>1. Elige un mapa</h3>
          {library.shelf.status === 'loading' ? (
            <p class="form-note" role="status">
              Abriendo tu mapoteca…
            </p>
          ) : null}
          {library.shelf.status === 'failed' ? (
            <p class="form-error" role="alert">
              {library.shelf.message}
            </p>
          ) : null}
          <ul class="quick-start-maps">
            {owned.map((map) => (
              <li key={map.id}>
                <button
                  type="button"
                  class="button button-quiet"
                  disabled={pending}
                  onClick={() => void start(() => startOnMap(board, campaignId, map.id))}
                >
                  {map.name}
                  <span class="visually-hidden">
                    {' '}
                    ({map.width} × {map.height})
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div class="dossier-actions">
            <button
              type="button"
              class="button"
              disabled={pending || library.shelf.status !== 'ready'}
              onClick={() =>
                void start(() =>
                  startOnBlankMap({ board, maps }, campaignId, library.shelf, crypto.randomUUID()),
                )
              }
            >
              Mapa en blanco
            </button>
            <a href={withBase('/mapas')}>Dibujar o importar un mapa</a>
          </div>
          <p class="form-note">
            El mapa en blanco mide {QUICK_MAP_COLUMNS} × {QUICK_MAP_ROWS} casillas.
          </p>
        </li>
        <li>
          <h3>2. Pon a tus personajes</h3>
          <p class="form-note">
            Con el mapa en la mesa, abre «Fichas» en el tablero y arrastra a cada personaje a su
            casilla.
          </p>
        </li>
      </ol>
      <p role="status" class="form-note">
        {pending ? 'Preparando la mesa…' : message}
      </p>
    </section>
  );
}
