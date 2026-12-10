import { catalog } from '../../content/catalog';
import { CatalogCard } from '../catalog/CatalogCard';
import '../catalog/catalog.css';
import { PageHeader } from '../layout/PageHeader';

export function Catalog() {
  return (
    <>
      <PageHeader
        title="Catálogo"
        lead="Aventuras de ejemplo de Bedian, ambientadas en el reino de Eriodor y pensadas para las reglas SRD 5.2. Elige una y reúne a tu grupo."
      />
      <ul class="catalog-list">
        {catalog.map((entry) => (
          <li key={entry.slug}>
            <CatalogCard entry={entry} />
          </li>
        ))}
      </ul>
    </>
  );
}
