import { useEffect, useRef, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { campaignErrorMessage, campaignTitleMessage } from '../../application/campaign/messages';
import { listedGames } from '../../application/campaign/summary';
import { withBase } from '../../application/navigation/paths';
import { checkCampaignTitle } from '../../domain/campaign/campaignTitle';
import { Field } from '../auth/Field';
import { focusField } from '../auth/focusField';
import { FlashNotice } from '../campaign/FlashNotice';
import { RemoveCampaign } from '../campaign/RemoveCampaign';
import { PageHeader } from '../layout/PageHeader';
import { useServices } from '../services/ServicesProvider';
import { SignedIn } from './characters/SignedIn';
import { useLoad } from './compendium/useLoad';
import '../campaign/campaigns.css';
import '../auth/forms.css';

const TITLE = 'Tus partidas';
const LEAD =
  'Las partidas que diriges y aquellas en las que juegas. Elige una para sentarte a su mesa.';

function NewCampaign() {
  const { campaigns } = useServices();
  const { route } = useLocation();
  const [title, setTitle] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const create = async (event: Event) => {
    event.preventDefault();
    if (busy) return;
    setFormError(null);
    const checked = checkCampaignTitle(title);
    setFieldError(checked.ok ? undefined : campaignTitleMessage(checked.issue));
    if (!checked.ok) {
      focusField('campaign-title');
      return;
    }
    setBusy(true);
    const result = await campaigns.create(checked.title);
    if (result.ok) route(withBase(`/campanas/${result.value.id}`));
    else {
      setBusy(false);
      setFormError(campaignErrorMessage(result.error));
    }
  };

  return (
    <section class="section campaign-new" aria-labelledby="new-campaign-heading">
      <h2 id="new-campaign-heading">Nueva campaña</h2>
      <form class="form" noValidate onSubmit={create}>
        <Field
          id="campaign-title"
          label="Título"
          type="text"
          value={title}
          autocomplete="off"
          error={fieldError}
          onInput={setTitle}
        />
        <div role="alert">{formError ? <p class="form-error">{formError}</p> : null}</div>
        <button class="button" type="submit" disabled={busy}>
          Crear campaña
        </button>
      </form>
    </section>
  );
}

function Listing() {
  const { campaigns } = useServices();
  const { state, retry } = useLoad(() => campaigns.listMine(), [campaigns]);
  const [gone, setGone] = useState<readonly string[]>([]);
  const [notice, setNotice] = useState('');
  const noticeBox = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (notice) noticeBox.current?.focus();
  }, [notice]);

  if (state.status === 'loading') {
    return (
      <p class="panel" role="status">
        Repasando tu estantería…
      </p>
    );
  }
  if (state.status === 'failed' || !state.data.ok) {
    const error = state.status === 'ready' && !state.data.ok ? state.data.error : 'unknown';
    return (
      <div class="panel" role="alert">
        <p>{campaignErrorMessage(error)}</p>
        <button type="button" class="cta" onClick={retry}>
          Reintentar
        </button>
      </div>
    );
  }
  const shelf = state.data.value.filter(({ id }) => !gone.includes(id));
  const games = listedGames(shelf);
  return (
    <>
      <div role="status">
        {notice ? (
          <p class="panel" ref={noticeBox} tabIndex={-1}>
            {notice}
          </p>
        ) : null}
      </div>
      <ul class="campaign-list">
        {games.map((game) => {
          const summary = shelf.find(({ id }) => id === game.id);
          return (
            <li key={game.id} class="campaign-item">
              <h2>
                <a href={withBase(game.path)}>{game.title}</a>
              </h2>
              {game.lead ? <p>{game.lead}</p> : null}
              {game.detail ? <p>{game.detail}</p> : null}
              {summary ? (
                <RemoveCampaign
                  campaign={summary}
                  onRemoved={(done) => {
                    setGone([...gone, summary.id]);
                    setNotice(done);
                  }}
                />
              ) : null}
            </li>
          );
        })}
      </ul>
      {games.length === 1 ? <p class="panel">Aún no tienes campañas: crea la primera.</p> : null}
    </>
  );
}

export function Campaigns() {
  return (
    <SignedIn title={TITLE} purpose="ver tus campañas">
      {() => (
        <div class="page-narrow">
          <PageHeader title={TITLE} lead={LEAD} />
          <FlashNotice />
          <Listing />
          <NewCampaign />
        </div>
      )}
    </SignedIn>
  );
}
