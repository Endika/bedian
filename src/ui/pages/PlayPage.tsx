import { useRoute } from 'preact-iso';
import { dossierErrorMessage } from '../../application/campaign/dossier/dossierMessages';
import { openDossier } from '../../application/campaign/dossier/openDossier';
import { campaignLoadMessage } from '../../application/campaign/messages';
import {
  NO_DOSSIER_MESSAGE,
  UNREADABLE_DOSSIER_MESSAGE,
} from '../../application/campaign/play/playMessages';
import { withBase } from '../../application/navigation/paths';
import { PlayCampaign } from '../campaign/play/PlayCampaign';
import { PageHeader } from '../layout/PageHeader';
import { useServices } from '../services/ServicesProvider';
import { SignedIn } from './characters/SignedIn';
import { useLoad } from './compendium/useLoad';
import '../auth/forms.css';

const TITLE = 'Jugar';
const LEAD = 'Elige la escena, lleva al grupo a su mapa y sigue la partida desde la mesa.';

async function load(services: ReturnType<typeof useServices>, id: string) {
  const opened = await openDossier(services.campaigns, services.dossiers, id, async () => []);
  if (opened.kind !== 'ready') return { opened, current: null };
  const current = await services.dossiers.currentScene(id);
  return { opened, current: current.ok ? current.value : null };
}

function Opened({ id }: { id: string }) {
  const services = useServices();
  const { state, retry } = useLoad(() => load(services, id), [services, id]);
  const back = (
    <p>
      <a href={withBase(`/campanas/${id}`)}>Volver a la campaña</a>
    </p>
  );
  const problem = (text: string, retryable: boolean) => (
    <>
      <PageHeader title={TITLE} />
      <div class="panel" role="alert">
        <p>{text}</p>
        {retryable ? (
          <button type="button" class="cta" onClick={retry}>
            Reintentar
          </button>
        ) : null}
      </div>
      {back}
    </>
  );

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
  if (state.status === 'failed') return problem(dossierErrorMessage('unknown'), true);
  const { opened, current } = state.data;
  if (opened.kind === 'campaign_error') {
    return problem(campaignLoadMessage(opened.error), opened.error !== 'forbidden');
  }
  if (opened.kind === 'dossier_error') return problem(dossierErrorMessage(opened.error), true);
  if (opened.kind === 'not_gm') return problem(dossierErrorMessage('forbidden'), false);
  if (opened.unreadable) return problem(UNREADABLE_DOSSIER_MESSAGE, false);
  if (opened.stored === null) return problem(NO_DOSSIER_MESSAGE, false);
  return (
    <>
      <PageHeader title={TITLE} lead={LEAD} />
      <p class="dossier-campaign">{opened.campaignTitle}</p>
      <p>
        <a class="cta" href={withBase(`/campanas/${id}/mesa`)}>
          Ir a la mesa
        </a>
      </p>
      <PlayCampaign
        campaignId={id}
        stored={opened.stored}
        version={opened.version}
        currentSceneId={current}
      />
      {back}
    </>
  );
}

export function PlayPage() {
  const { id } = useRoute().params as { id: string };
  return (
    <SignedIn title={TITLE} purpose="jugar tu campaña">
      {() => (
        <div class="page-narrow play-page">
          <Opened id={id} />
        </div>
      )}
    </SignedIn>
  );
}
