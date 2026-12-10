import { withBase } from '../../application/navigation/paths';
import type { CatalogEntry } from '../../domain/catalog/CatalogEntry';
import { useSessionState } from '../auth/SessionProvider';
import '../layout/actions.css';
import './catalog.css';

function range(from: number, to: number): string {
  return from === to ? `${from}` : `${from}–${to}`;
}

function hours(value: number): string {
  return `${String(value).replace('.', ',')} h`;
}

export function CatalogCard({ entry }: { entry: CatalogEntry }) {
  const { session, ready } = useSessionState();
  const titleId = `catalog-${entry.slug}`;
  const soonId = `${titleId}-soon`;

  return (
    <article class="catalog-card" aria-labelledby={titleId}>
      <h2 id={titleId}>{entry.title}</h2>
      <p>{entry.pitch}</p>
      <dl class="catalog-facts">
        <dt>Niveles</dt>
        <dd>{range(...entry.levels)}</dd>
        <dt>Duración</dt>
        <dd>{hours(entry.durationHours)}</dd>
        <dt>Grupo</dt>
        <dd>{range(...entry.players)} personas</dd>
      </dl>
      <ul class="catalog-tags" aria-label="Etiquetas">
        {entry.tags.map((tag) => (
          <li key={tag}>{tag}</li>
        ))}
      </ul>
      {ready &&
        (session ? (
          <div class="catalog-action">
            <button type="button" class="cta" disabled aria-describedby={soonId}>
              Preparar campaña
            </button>
            <span class="catalog-soon" id={soonId}>
              Llega pronto
            </span>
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
