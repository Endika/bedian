import { useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { campaignErrorMessage, campaignTitleMessage } from '../../application/campaign/messages';
import {
  peopleLabel,
  roleLabel,
  summaryPath,
  summaryTitle,
} from '../../application/campaign/summary';
import { withBase } from '../../application/navigation/paths';
import { checkCampaignTitle } from '../../domain/campaign/campaignTitle';
import { Field } from '../auth/Field';
import { focusField } from '../auth/focusField';
import { FlashNotice } from '../campaign/FlashNotice';
import { PageHeader } from '../layout/PageHeader';
import { useServices } from '../services/ServicesProvider';
import { SignedIn } from './characters/SignedIn';
import { useLoad } from './compendium/useLoad';
import '../campaign/campaigns.css';
import '../auth/forms.css';

const TITLE = 'Tus partidas';
const LEAD = 'Las mesas que diriges y aquellas en las que juegas.';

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
  if (state.data.value.length === 0) {
    return <p class="panel">Tu estantería está vacía: crea tu primera campaña.</p>;
  }
  return (
    <ul class="campaign-list">
      {state.data.value.map((summary) => (
        <li key={summary.id} class="campaign-item">
          <h2>
            <a href={withBase(summaryPath(summary))}>{summaryTitle(summary)}</a>
          </h2>
          <p>
            {roleLabel(summary.role)} · {peopleLabel(summary.memberCount)}
          </p>
        </li>
      ))}
    </ul>
  );
}

export function Campaigns() {
  return (
    <SignedIn title={TITLE} purpose="ver tus campañas">
      {() => (
        <div class="page-narrow">
          <PageHeader title={TITLE} lead={LEAD} />
          <FlashNotice />
          <NewCampaign />
          <Listing />
          <p>
            <a href={withBase('/mesa')}>Mesa de pruebas</a>: un tablero aparte para probar fichas,
            mapas y tiradas sin tocar ninguna campaña.
          </p>
        </div>
      )}
    </SignedIn>
  );
}
