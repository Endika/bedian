import { useEffect, useState } from 'preact/hooks';
import { AMBIENT_CATEGORY_LABELS, findAmbient } from '../../application/ambient/findAmbient';
import { ambientPiece } from '../../application/board/table/pieces';
import { counted } from '../../application/shared/plural';
import { AMBIENT_CATEGORIES, type AmbientScript } from '../../domain/ambient/AmbientScript';
import { useServices } from '../services/ServicesProvider';
import { Draggable, type PieceHandlers } from './Draggable';

type Library =
  { state: 'loading' } | { state: 'failed' } | { state: 'ready'; scripts: AmbientScript[] };

function useAmbientScripts(): Library {
  const { ambient } = useServices();
  const [library, setLibrary] = useState<Library>({ state: 'loading' });
  useEffect(() => {
    let current = true;
    ambient.scripts().then(
      (scripts) => current && setLibrary({ state: 'ready', scripts: [...scripts] }),
      () => current && setLibrary({ state: 'failed' }),
    );
    return () => {
      current = false;
    };
  }, [ambient]);
  return library;
}

const countText = (count: number): string => counted(count, 'personaje', 'personajes');

/** The background characters of the library, to filter by category and search by name, and to put on the board as any other piece. */
export function AmbientSection({ handlers }: { handlers: PieceHandlers }) {
  const { illustrations } = useServices();
  const library = useAmbientScripts();
  const [category, setCategory] = useState<AmbientScript['category'] | null>(null);
  const [query, setQuery] = useState('');
  const found = library.state === 'ready' ? findAmbient(library.scripts, category, query) : [];
  return (
    <section aria-labelledby="pieces-ambient">
      <h3 id="pieces-ambient">Ambiente</h3>
      {library.state === 'loading' ? <p class="form-note">Cargando el ambiente…</p> : null}
      {library.state === 'failed' ? (
        <p class="form-note" role="alert">
          No se ha podido cargar el ambiente.
        </p>
      ) : null}
      {library.state === 'ready' ? (
        <>
          <label>
            Categoría
            <select
              class="control"
              value={category ?? ''}
              onChange={(event) =>
                setCategory(
                  AMBIENT_CATEGORIES.find((option) => option === event.currentTarget.value) ?? null,
                )
              }
            >
              <option value="">Todas</option>
              {AMBIENT_CATEGORIES.map((option) => (
                <option key={option} value={option}>
                  {AMBIENT_CATEGORY_LABELS[option]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Buscar
            <input
              class="control"
              type="search"
              value={query}
              onInput={(event) => setQuery(event.currentTarget.value)}
            />
          </label>
          <p class="form-note" role="status">
            {found.length === 0 ? 'Ningún personaje coincide.' : countText(found.length)}
          </p>
          {found.map((script) => {
            const piece = ambientPiece(script);
            return (
              <Draggable
                key={script.id}
                piece={piece}
                caption={piece.label}
                face={illustrations.ambient(script.id)}
                props={handlers}
              />
            );
          })}
        </>
      ) : null}
    </section>
  );
}
