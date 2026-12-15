import { useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { campaignErrorMessage } from '../../application/campaign/messages';
import { DOSSIER_UNSAVED_MESSAGE } from '../../application/catalog/messages';
import { prepareFromCatalog } from '../../application/catalog/prepareFromCatalog';
import { withBase } from '../../application/navigation/paths';
import { catalog } from '../../content/catalog';
import type { CatalogEntry } from '../../domain/catalog/CatalogEntry';
import { setFlash } from '../campaign/flash';
import { CatalogCard } from '../catalog/CatalogCard';
import '../catalog/catalog.css';
import { PageHeader } from '../layout/PageHeader';
import { useServices } from '../services/ServicesProvider';

export function Catalog() {
  const { campaigns, dossiers } = useServices();
  const { route } = useLocation();
  const [preparing, setPreparing] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ slug: string; message: string } | null>(null);

  const prepare = async (entry: CatalogEntry) => {
    if (preparing) return;
    setFailure(null);
    setPreparing(entry.slug);
    const result = await prepareFromCatalog(campaigns, dossiers, entry);
    if (result.kind === 'campaign_error') {
      setPreparing(null);
      setFailure({ slug: entry.slug, message: campaignErrorMessage(result.error) });
      return;
    }
    if (result.kind === 'dossier_unsaved') setFlash(DOSSIER_UNSAVED_MESSAGE);
    route(withBase(`/campanas/${result.campaignId}/dosier`));
  };

  return (
    <>
      <PageHeader
        title="Catálogo"
        lead="Aventuras de ejemplo de Bedian, ambientadas en el reino de Eriodor y pensadas para las reglas SRD 5.2. Elige una y reúne a tu grupo."
      />
      <ul class="catalog-list">
        {catalog.map((entry) => (
          <li key={entry.slug}>
            <CatalogCard
              entry={entry}
              preparing={preparing === entry.slug}
              locked={preparing !== null}
              error={failure?.slug === entry.slug ? failure.message : null}
              onPrepare={() => prepare(entry)}
            />
          </li>
        ))}
      </ul>
    </>
  );
}
