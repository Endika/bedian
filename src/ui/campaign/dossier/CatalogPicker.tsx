import { catalog } from '../../../content/catalog';
import type { CatalogEntry } from '../../../domain/catalog/CatalogEntry';

type Props = {
  onPick(entry: CatalogEntry): void;
  onCancel(): void;
};

export function CatalogPicker({ onPick, onCancel }: Props) {
  return (
    <section class="dossier-picker" aria-labelledby="dossier-picker-title">
      <h3 id="dossier-picker-title" tabIndex={-1}>
        Elige una aventura
      </h3>
      <p>Su dosier se carga aquí sin guardarse: revísalo, cámbialo y guarda cuando quieras.</p>
      <ul class="dossier-picker-list">
        {catalog.map((entry) => (
          <li key={entry.slug}>
            <h4>{entry.title}</h4>
            <p>{entry.pitch}</p>
            <button
              class="button"
              type="button"
              aria-label={`Cargar el dosier de ${entry.title}`}
              onClick={() => onPick(entry)}
            >
              Cargar este dosier
            </button>
          </li>
        ))}
      </ul>
      <button
        id="dossier-picker-cancel"
        class="button button-quiet"
        type="button"
        onClick={onCancel}
      >
        Cancelar
      </button>
    </section>
  );
}
