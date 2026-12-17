import { dossierErrorMessage } from '../../../application/campaign/dossier/dossierMessages';
import { openDossier } from '../../../application/campaign/dossier/openDossier';
import { campaignLoadMessage } from '../../../application/campaign/messages';
import {
  NO_DOSSIER_MESSAGE,
  UNREADABLE_DOSSIER_MESSAGE,
} from '../../../application/campaign/play/playMessages';
import { monstersOrNone } from '../../../application/campaign/play/travel';
import { useLoad } from '../../pages/compendium/useLoad';
import { useServices } from '../../services/ServicesProvider';
import { PlayCampaign } from './PlayCampaign';

async function load(services: ReturnType<typeof useServices>, id: string) {
  const opened = await openDossier(services.campaigns, services.dossiers, id, async () => []);
  if (opened.kind !== 'ready') return { opened, current: null, monsters: [], gmMode: null };
  const current = await services.dossiers.currentScene(id);
  const settings = await services.campaigns.getSettings(id);
  return {
    opened,
    current: current.ok ? current.value : null,
    monsters: await monstersOrNone(services.compendium),
    gmMode: settings.ok ? settings.value.gmMode : null,
  };
}

/** The scenes of the dossier with their maps, for the game master of a campaign: where to draw a map for a place and where to make up a scene. */
export function ScenesSection({ campaignId }: { campaignId: string }) {
  const services = useServices();
  const { state, retry } = useLoad(() => load(services, campaignId), [services, campaignId]);
  const problem = (text: string, retryable: boolean) => (
    <div class="panel" role="alert">
      <p>{text}</p>
      {retryable ? (
        <button type="button" class="cta" onClick={retry}>
          Reintentar
        </button>
      ) : null}
    </div>
  );

  const content = () => {
    if (state.status === 'loading') {
      return (
        <p class="panel" role="status">
          Abriendo las escenas…
        </p>
      );
    }
    if (state.status === 'failed') return problem(dossierErrorMessage('unknown'), true);
    const { opened, current, monsters, gmMode } = state.data;
    if (opened.kind === 'campaign_error') {
      return problem(campaignLoadMessage(opened.error), opened.error !== 'forbidden');
    }
    if (opened.kind === 'dossier_error') return problem(dossierErrorMessage(opened.error), true);
    if (opened.kind === 'not_gm') return problem(dossierErrorMessage('forbidden'), false);
    if (opened.unreadable) return problem(UNREADABLE_DOSSIER_MESSAGE, false);
    if (opened.stored === null) return <p class="panel">{NO_DOSSIER_MESSAGE}</p>;
    return (
      <>
        <p class="form-note">
          Dibuja o elige el mapa de cada lugar, lleva al grupo a una escena e inventa escenas sobre
          la marcha. Durante la partida, la barra de la mesa te mueve entre ellas.
        </p>
        <PlayCampaign
          campaignId={campaignId}
          stored={opened.stored}
          version={opened.version}
          currentSceneId={current}
          monsters={monsters}
          gmMode={gmMode}
        />
      </>
    );
  };

  return (
    <section class="section" aria-labelledby="scenes-heading">
      <h2 id="scenes-heading">Escenas y mapas</h2>
      {content()}
    </section>
  );
}
