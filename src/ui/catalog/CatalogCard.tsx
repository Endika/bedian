import { withBase } from '../../application/navigation/paths';
import type { CatalogEntry } from '../../domain/catalog/CatalogEntry';
import { useSessionState } from '../auth/SessionProvider';
import '../auth/forms.css';
import '../layout/actions.css';
import { Icon } from '../layout/icons';
import './catalog.css';

function range(from: number, to: number): string {
  return from === to ? `${from}` : `${from}–${to}`;
}

function hours(value: number): string {
  return `${String(value).replace('.', ',')} h`;
}

type Props = {
  entry: CatalogEntry;
  /** This card is the one being prepared. */
  preparing: boolean;
  /** Some card is being prepared: no other may start. */
  locked: boolean;
  error: string | null;
  onPrepare(): void;
};

export function CatalogCard({ entry, preparing, locked, error, onPrepare }: Props) {
  const { session, ready } = useSessionState();
  const titleId = `catalog-${entry.slug}`;

  return (
    <article class="catalog-card" aria-labelledby={titleId}>
      <h2 id={titleId}>{entry.title}</h2>
      <p>{entry.pitch}</p>
      <dl class="catalog-facts">
        <div>
          <dt>
            <Icon name="levels" size={16} />
            Niveles
          </dt>
          <dd>{range(...entry.levels)}</dd>
        </div>
        <div>
          <dt>
            <Icon name="clock" size={16} />
            Duración
          </dt>
          <dd>{hours(entry.durationHours)}</dd>
        </div>
        <div>
          <dt>
            <Icon name="group" size={16} />
            Grupo
          </dt>
          <dd>{range(...entry.players)} personas</dd>
        </div>
      </dl>
      <ul class="catalog-tags" aria-label="Etiquetas">
        {entry.tags.map((tag) => (
          <li key={tag}>{tag}</li>
        ))}
      </ul>
      {ready &&
        (session ? (
          <div class="catalog-action">
            <button
              type="button"
              class="cta"
              aria-disabled={locked ? 'true' : undefined}
              onClick={onPrepare}
            >
              {preparing ? 'Preparando…' : 'Preparar esta campaña'}
            </button>
            {error ? (
              <p class="form-error" role="alert">
                {error}
              </p>
            ) : null}
          </div>
        ) : (
          <div class="catalog-action">
            <a class="cta" href={withBase('/entrar')}>
              Jugar
            </a>
          </div>
        ))}
    </article>
  );
}
