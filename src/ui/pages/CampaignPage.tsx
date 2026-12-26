import { useState } from 'preact/hooks';
import { useLocation, useRoute } from 'preact-iso';
import type { CampaignStoreError } from '../../application/campaign/CampaignAccess';
import { campaignLoadMessage } from '../../application/campaign/messages';
import { roleLead, summaryPath, summaryTitle } from '../../application/campaign/summary';
import { withBase } from '../../application/navigation/paths';
import { CompanionsSection } from '../campaign/companion/CompanionsSection';
import { setFlash } from '../campaign/flash';
import { HomebrewSection } from '../campaign/HomebrewSection';
import { ScenesSection } from '../campaign/play/ScenesSection';
import { RemoveCampaign } from '../campaign/RemoveCampaign';
import { SeatsSection } from '../campaign/SeatsSection';
import { PageHeader } from '../layout/PageHeader';
import { useServices } from '../services/ServicesProvider';
import { SignedIn } from './characters/SignedIn';
import { useLoad } from './compendium/useLoad';
import '../auth/forms.css';

const TITLE = 'Gestionar la partida';

function Opened({ id }: { id: string }) {
  const { campaigns } = useServices();
  const { state, retry } = useLoad(() => campaigns.listMine(), [campaigns, id]);
  const [seatsChanged, setSeatsChanged] = useState(0);
  const [castChanged, setCastChanged] = useState(0);
  const { route } = useLocation();

  if (state.status === 'loading') {
    return (
      <>
        <PageHeader title={TITLE} />
        <p class="panel" role="status">
          Abriendo la campaña…
        </p>
      </>
    );
  }
  const found =
    state.status === 'ready' && state.data.ok
      ? state.data.value.find((summary) => summary.id === id)
      : undefined;
  if (!found) {
    const error: CampaignStoreError =
      state.status === 'ready' ? (state.data.ok ? 'forbidden' : state.data.error) : 'unknown';
    return (
      <>
        <PageHeader title={TITLE} />
        <div class="panel" role="alert">
          <p>{campaignLoadMessage(error)}</p>
          {error === 'forbidden' ? null : (
            <button type="button" class="cta" onClick={retry}>
              Reintentar
            </button>
          )}
          <p>
            <a href={withBase('/campanas')}>Volver a tus campañas</a>
          </p>
        </div>
      </>
    );
  }
  return (
    <>
      <PageHeader title={TITLE} lead={`${summaryTitle(found)}. ${roleLead(found.role)}`} />
      <p>
        <a class="cta" href={withBase(summaryPath(found))}>
          Volver a la mesa
        </a>
      </p>
      <p>
        <a href={withBase(`/campanas/${found.id}/ajustes`)}>Ajustes de la mesa</a>
      </p>
      {found.role === 'gm' ? (
        <p>
          <a href={withBase(`/campanas/${found.id}/dosier`)}>Dosier del máster</a>
        </p>
      ) : null}
      {found.role === 'gm' && found.kind === 'campaign' ? (
        <ScenesSection campaignId={found.id} />
      ) : null}
      {found.role === 'gm' ? (
        <HomebrewSection campaignId={found.id} changed={seatsChanged + castChanged} />
      ) : null}
      <SeatsSection
        campaign={found}
        changed={seatsChanged}
        onChanged={() => setCastChanged((count) => count + 1)}
      />
      <CompanionsSection
        campaign={found}
        changed={castChanged}
        onSeatsChanged={() => setSeatsChanged((count) => count + 1)}
      />
      <p>
        <RemoveCampaign
          campaign={found}
          onRemoved={(done) => {
            setFlash(done);
            route(withBase('/campanas'));
          }}
        />
      </p>
      <p>
        <a href={withBase('/campanas')}>Volver a tus campañas</a>
      </p>
    </>
  );
}

export function CampaignPage() {
  const { id } = useRoute().params as { id: string };
  return (
    <SignedIn title={TITLE} purpose="gestionar tu partida">
      {() => (
        <div class="page-narrow">
          <Opened id={id} />
        </div>
      )}
    </SignedIn>
  );
}
