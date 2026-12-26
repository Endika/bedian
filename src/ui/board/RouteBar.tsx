import { routeCountText } from '../../application/board/table/routeMessages';

type Props = {
  label: string;
  count: number;
  onDone(): void;
  onUndo(): void;
  onClear(): void;
  onCancel(): void;
};

export function RouteBar({ label, count, onDone, onUndo, onClear, onCancel }: Props) {
  const empty = count === 0;
  return (
    <fieldset class="table-placing-bar table-route-bar">
      <legend class="visually-hidden">{`Ruta de «${label}»`}</legend>
      <output class="table-route-count">{routeCountText(count)}</output>
      <button type="button" class="button" onClick={onDone}>
        Listo
      </button>
      <button
        type="button"
        class="button button-quiet"
        aria-disabled={empty ? 'true' : undefined}
        onClick={onUndo}
      >
        Quitar el último
      </button>
      <button
        type="button"
        class="button button-quiet"
        aria-disabled={empty ? 'true' : undefined}
        onClick={onClear}
      >
        Borrar la ruta
      </button>
      <button type="button" class="button button-quiet" onClick={onCancel}>
        Cancelar
      </button>
    </fieldset>
  );
}
