import { useState } from 'preact/hooks';
import { isSideText } from '../../../application/board/editor/sideRange';
import { MAP_SIZE_MESSAGE } from '../../../application/board/messages';
import { MAX_SIDE, MIN_SIDE } from '../../../domain/board/GridMap';

type Props = { width: number; height: number; onResize(width: number, height: number): void };

export function SizeForm({ width, height, onResize }: Props) {
  const [columns, setColumns] = useState(String(width));
  const [rows, setRows] = useState(String(height));
  const [error, setError] = useState<string | null>(null);

  const submit = (event: Event) => {
    event.preventDefault();
    if (!isSideText(columns) || !isSideText(rows)) {
      setError(MAP_SIZE_MESSAGE);
      return;
    }
    setError(null);
    onResize(Number(columns), Number(rows));
  };

  return (
    <form class="size-form" onSubmit={submit} aria-label="Tamaño del mapa" noValidate>
      <label>
        Ancho
        <input
          type="number"
          inputMode="numeric"
          min={MIN_SIDE}
          max={MAX_SIDE}
          value={columns}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby="size-help"
          onInput={(event) => setColumns(event.currentTarget.value)}
        />
      </label>
      <label>
        Alto
        <input
          type="number"
          inputMode="numeric"
          min={MIN_SIDE}
          max={MAX_SIDE}
          value={rows}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby="size-help"
          onInput={(event) => setRows(event.currentTarget.value)}
        />
      </label>
      <button type="submit" class="tool">
        Cambiar tamaño
      </button>
      <p id="size-help" class="size-help" role={error ? 'alert' : undefined}>
        {error ?? 'Al encoger el mapa se pierde lo que queda fuera; se puede deshacer.'}
      </p>
    </form>
  );
}
