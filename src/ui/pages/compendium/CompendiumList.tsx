import { useEffect, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import type { Category } from '../../../application/compendium/categories';
import {
  applyCriteria,
  type Criteria,
  criteriaToSearch,
  hasCriteria,
  isSwitch,
  readCriteria,
  withFacetValue,
} from '../../../application/compendium/criteria';
import type { ListEntry, Listing } from '../../../application/compendium/listings';
import { loadListing } from '../../../application/compendium/loadListing';
import { documentTitle } from '../../../application/navigation/paths';
import { useServices } from '../../services/ServicesProvider';
import {
  Breadcrumb,
  CreatureImage,
  EntryLink,
  EquipmentImage,
  MagicItemImage,
  PageTitle,
  SpellImage,
} from './parts';
import { Loaded } from './useLoad';

const PAGE_SIZE = 60;

function resultsText(count: number): string {
  return count === 1 ? '1 resultado' : `${count} resultados`;
}

function Results({ listing, category }: { listing: Listing<ListEntry>; category: Category }) {
  const { path, query, route } = useLocation();
  useEffect(() => {
    document.title = documentTitle(`${category.title} · Compendio`, false);
  }, [category.title]);
  const criteria = readCriteria(query, listing.facets);
  const matches = applyCriteria(listing.entries, listing.facets, criteria);
  const signature = criteriaToSearch(criteria);
  const [expanded, setExpanded] = useState({ signature, shown: PAGE_SIZE });
  const shown = expanded.signature === signature ? expanded.shown : PAGE_SIZE;

  const change = (next: Criteria) => route(`${path}${criteriaToSearch(next)}`, true);
  const visible = matches.slice(0, shown);
  const idPrefix = `compendium-${category.id}`;

  return (
    <>
      {/* biome-ignore lint/a11y/useSemanticElements: <search> is not supported by the older tablets this app targets */}
      <div class="filters" role="search" aria-label={`Buscar en ${category.title}`}>
        <div class="filter filter-search">
          <label for={`${idPrefix}-q`}>Buscar por nombre</label>
          <input
            id={`${idPrefix}-q`}
            type="search"
            value={criteria.query}
            autocomplete="off"
            onInput={(event) => change({ ...criteria, query: event.currentTarget.value })}
          />
        </div>
        {listing.facets.map((facet) => {
          const id = `${idPrefix}-${facet.key}`;
          const value = criteria.values[facet.key] ?? '';
          return isSwitch(facet) ? (
            <div class="filter filter-switch" key={facet.key}>
              <input
                id={id}
                type="checkbox"
                checked={value !== ''}
                onChange={(event) =>
                  change(
                    withFacetValue(criteria, facet.key, event.currentTarget.checked ? '1' : ''),
                  )
                }
              />
              <label for={id}>{facet.label}</label>
            </div>
          ) : (
            <div class="filter" key={facet.key}>
              <label for={id}>{facet.label}</label>
              <select
                class="control"
                id={id}
                value={value}
                onChange={(event) =>
                  change(withFacetValue(criteria, facet.key, event.currentTarget.value))
                }
              >
                <option value="">Todos</option>
                {facet.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          );
        })}
        {hasCriteria(criteria) ? (
          <button type="button" class="cta cta-quiet" onClick={() => route(path, true)}>
            Limpiar filtros
          </button>
        ) : null}
      </div>
      <p class="results-count" aria-live="polite">
        {resultsText(matches.length)}
      </p>
      {matches.length === 0 ? (
        <p class="compendium-notice">
          Ni la bola de cristal ve nada por aquí: ningún resultado. Prueba con otras palabras o
          quita algún filtro.
        </p>
      ) : (
        <ul class="results">
          {visible.map((entry) => (
            <li key={`${entry.path}`}>
              <EntryLink path={entry.path}>
                {category.id === 'equipment' ? <EquipmentImage itemId={entry.id} /> : null}
                {category.id === 'magic-items' ? <MagicItemImage itemId={entry.id} /> : null}
                {category.id === 'spells' ? <SpellImage spellId={entry.id} /> : null}
                {category.id === 'monsters' ? <CreatureImage monsterId={entry.id} /> : null}
                <span class="result-text">
                  <span class="result-name">{entry.name}</span>
                  <span class="visually-hidden">. </span>
                  <span class="result-summary">{entry.summary}</span>
                </span>
              </EntryLink>
            </li>
          ))}
        </ul>
      )}
      {matches.length > visible.length ? (
        <button
          type="button"
          class="cta cta-quiet more"
          onClick={() => setExpanded({ signature, shown: shown + PAGE_SIZE })}
        >
          Mostrar más ({matches.length - visible.length} restantes)
        </button>
      ) : null}
    </>
  );
}

export function CompendiumList({ category }: { category: Category }) {
  const { compendium } = useServices();
  return (
    <>
      <Breadcrumb trail={[{ label: category.title }]} />
      <PageTitle key={category.id} title={category.title} lead={category.lead} />
      <Loaded load={() => loadListing(category.id, compendium)} deps={[category.id, compendium]}>
        {(listing) => <Results listing={listing} category={category} />}
      </Loaded>
    </>
  );
}
