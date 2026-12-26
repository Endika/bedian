import { useState } from 'preact/hooks';

/** Shown until the person has read it. */
export function QuickHint() {
  const [read, setRead] = useState(false);
  return read ? null : (
    <p class="panel table-quick-hint" role="status">
      Mapa en la mesa. Ahora pon a tus personajes: abre «Fichas» en el tablero y arrástralos a su
      casilla.{' '}
      <button type="button" class="button button-quiet" onClick={() => setRead(true)}>
        Entendido
      </button>
    </p>
  );
}
