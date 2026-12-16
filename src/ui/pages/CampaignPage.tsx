import { useState } from 'preact/hooks';
import { useRoute } from 'preact-iso';
import type { CampaignStoreError } from '../../application/campaign/CampaignAccess';
import { campaignLoadMessage } from '../../application/campaign/messages';
import { roleLead, summaryTitle } from '../../application/campaign/summary';
import { withBase } from '../../application/navigation/paths';
import { CompanionsSection } from '../campaign/companion/CompanionsSection';
import { SeatsSection } from '../campaign/SeatsSection';
import { PageHeader } from '../layout/PageHeader';
import { useServices } from '../services/ServicesProvider';
import { SignedIn } from './characters/SignedIn';
import { useLoad } from './compendium/useLoad';
import '../auth/forms.css';

const TITLE = 'Campaña';

/** Where the group left off, for the game master only: the title of a scene is the game master's own and no player is ever sent it. */
function Continue({ id }: { id: string }) {
  const { dossiers } = useServices();
  const { state } = useLoad(async () => {
    const current = await dossiers.currentScene(id);
    if (!current.ok || current.value === null) return null;
    const stored = await dossiers.load(id);
    const scenes = stored.ok ? (stored.value?.dossier?.scenes ?? []) : [];
    const position = scenes.findIndex((scene) => scene.id === current.value);
    const scene = scenes[position];
    return scene ? { number: position + 1, title: scene.title } : null;
  }, [dossiers, id]);
  if (state.status !== 'ready' || state.data === null) return null;
  return (
    <p>
      <a class="cta" href={withBase(`/campanas/${id}/jugar`)}>
        Continuar · Escena {state.data.number}: {state.data.title}
      </a>
    </p>
  );
}

function Opened({ id }: { id: string }) {
  const { campaigns } = useServices();
  const { state, retry } = useLoad(() => campaigns.listMine(), [campaigns, id]);
  const [seatsChanged, setSeatsChanged] = useState(0);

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
      <PageHeader title={summaryTitle(found)} lead={roleLead(found.role)} />
      {found.role === 'gm' ? (
        <>
          <Continue id={found.id} />
          <p>
            <a class="cta" href={withBase(`/campanas/${found.id}/jugar`)}>
              Jugar
            </a>
          </p>
        </>
      ) : null}
      <p>
        <a
          class={found.role === 'gm' ? 'button' : 'cta'}
          href={withBase(`/campanas/${found.id}/mesa`)}
        >
          Ir a la mesa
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
      <SeatsSection campaign={found} changed={seatsChanged} />
      <CompanionsSection
        campaign={found}
        onSeatsChanged={() => setSeatsChanged((count) => count + 1)}
      />
      <p>
        <a href={withBase('/campanas')}>Volver a tus campañas</a>
      </p>
    </>
  );
}

export function CampaignPage() {
  const { id } = useRoute().params as { id: string };
  return (
    <SignedIn title={TITLE} purpose="abrir tu campaña">
      {() => (
        <div class="page-narrow">
          <Opened id={id} />
        </div>
      )}
    </SignedIn>
  );
}
