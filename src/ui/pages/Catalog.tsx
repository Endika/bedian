import { catalog } from '../../content/catalog';
import { CatalogCard } from '../catalog/CatalogCard';
import '../catalog/catalog.css';

export function Catalog() {
  return (
    <>
      <h1>Catálogo</h1>
      <p class="catalog-note">
        Aventuras de ejemplo de Bedian, ambientadas en el reino de Eriodor y pensadas para las
        reglas SRD 5.2. Elige una y reúne a tu grupo.
      </p>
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
