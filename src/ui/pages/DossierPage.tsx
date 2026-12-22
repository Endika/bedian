import { useEffect, useRef } from 'preact/hooks';
import { useRoute } from 'preact-iso';
import type { DossierError } from '../../application/campaign/dossier/DossierRepository';
import { dossierErrorMessage } from '../../application/campaign/dossier/dossierMessages';
import { openDossier } from '../../application/campaign/dossier/openDossier';
import { campaignLoadMessage } from '../../application/campaign/messages';
import { RETURN_PLACE } from '../../application/navigation/dossierReturn';
import { withBase } from '../../application/navigation/paths';
import { DossierEditor } from '../campaign/dossier/DossierEditor';
import { FlashNotice } from '../campaign/FlashNotice';
import { PageHeader } from '../layout/PageHeader';
import { useServices } from '../services/ServicesProvider';
import { SignedIn } from './characters/SignedIn';
import { useLoad } from './compendium/useLoad';
import '../auth/forms.css';

const TITLE = 'Dosier';
const LEAD = 'Lo que sabe el máster y el grupo no. Solo lo ve quien dirige la mesa.';
const PLAYER_NOTE = 'Esto es cosa del máster';

function Opened({ id, userId }: { id: string; userId: string }) {
  const returnTo = useRoute().query[RETURN_PLACE];
  const { campaigns, dossiers, compendium } = useServices();
  const { state, retry } = useLoad(
    () => openDossier(campaigns, dossiers, id, async () => (await compendium.monsters()).entries),
    [campaigns, dossiers, compendium, id],
  );
  const heading = useRef<HTMLHeadingElement>(null);
  const refocus = useRef(false);
  const reload = () => {
    refocus.current = true;
    retry();
  };
  useEffect(() => {
    if (state.status !== 'ready' || !refocus.current) return;
    refocus.current = false;
    (heading.current as HTMLHeadingElement).focus();
  }, [state]);
  const back = (
    <p>
      <a href={withBase(`/campanas/${id}`)}>Volver a la campaña</a>
    </p>
  );

  if (state.status === 'loading') {
    return (
      <>
        <PageHeader title={TITLE} />
        <p class="panel" role="status">
          Abriendo el dosier…
        </p>
      </>
    );
  }
  const failed = (error: DossierError) => (
    <>
      <PageHeader title={TITLE} focusRef={heading} />
      <div class="panel" role="alert">
        <p>{dossierErrorMessage(error)}</p>
        <button type="button" class="cta" onClick={retry}>
          Reintentar
        </button>
      </div>
      {back}
    </>
  );
  if (state.status === 'failed') return failed('unknown');
  const opened = state.data;
  if (opened.kind === 'dossier_error') return failed(opened.error);
  if (opened.kind === 'campaign_error') {
    return (
      <>
        <PageHeader title={TITLE} focusRef={heading} />
        <div class="panel" role="alert">
          <p>{campaignLoadMessage(opened.error)}</p>
          {opened.error === 'forbidden' ? null : (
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
  if (opened.kind === 'not_gm') {
    return (
      <>
        <PageHeader title={TITLE} focusRef={heading} />
        <p class="panel" role="status">
          {PLAYER_NOTE}
        </p>
        {back}
      </>
    );
  }
  return (
    <>
      <PageHeader title={TITLE} lead={LEAD} focusRef={heading} />
      <FlashNotice />
      <p class="dossier-campaign">{opened.campaignTitle}</p>
      {back}
      <DossierEditor
        campaignId={id}
        userId={userId}
        focusTitle={() => (heading.current as HTMLHeadingElement).focus()}
        stored={opened.stored}
        opened={opened.dossier}
        linked={opened.linked}
        linkSkipped={opened.linkSkipped}
        cleaned={opened.cleaned}
        version={opened.version}
        unreadable={opened.unreadable}
        reload={reload}
        returnTo={returnTo}
      />
    </>
  );
}

export function DossierPage() {
  const { id } = useRoute().params as { id: string };
  return (
    <SignedIn title={TITLE} purpose="abrir el dosier">
      {(session) => (
        <div class="page-narrow">
          <Opened id={id} userId={session.userId} />
        </div>
      )}
    </SignedIn>
  );
}
