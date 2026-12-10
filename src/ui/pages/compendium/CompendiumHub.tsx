import { CATEGORIES, compendiumPath } from '../../../application/compendium/categories';
import { withBase } from '../../../application/navigation/paths';
import { useServices } from '../../services/ServicesProvider';
import { PageTitle } from './parts';

export function CompendiumHub() {
  const counts = useServices().compendium.counts();
  return (
    <>
      <PageTitle
        title="Compendio"
        lead="Todo el documento de referencia del sistema 5.2.1, en español: busca, filtra y consulta sin salir de la taberna."
      />
      <ul class="hub-grid">
        {CATEGORIES.map((category) => (
          <li key={category.id}>
            <article class="catalog-card hub-card">
              <h2>
                <a href={withBase(compendiumPath(category.slug))}>{category.title}</a>
              </h2>
              <p>{category.lead}</p>
              <p class="hub-count">
                <strong>{counts[category.id]}</strong> entradas
              </p>
            </article>
          </li>
        ))}
      </ul>
    </>
  );
}
