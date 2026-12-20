import { useEffect, useState } from 'preact/hooks';
import { serializeOwnData } from '../../application/account/exportFile';
import { accountErrorMessage } from '../../application/account/messages';
import {
  DELETE_CONFIRMATION,
  EXPORT_FILE_NAME,
  isDeleteConfirmed,
  MAX_DISPLAY_NAME_LENGTH,
  validateDisplayName,
} from '../../application/account/rules';
import { PASSWORD_CHANGED_MESSAGE, UNCONFIGURED_MESSAGE } from '../../application/auth/messages';
import { clearLocalData } from '../../application/board/editor/draftStore';
import { mapErrorMessage } from '../../application/board/messages';
import { dossierErrorMessage } from '../../application/campaign/dossier/dossierMessages';
import { campaignErrorMessage } from '../../application/campaign/messages';
import { seatErrorMessage } from '../../application/campaign/seatMessages';
import { characterErrorMessage } from '../../application/character/messages';
import { diceErrorMessage } from '../../application/dice/messages';
import { withBase } from '../../application/navigation/paths';
import { downloadJson } from '../account/downloadJson';
import { Field } from '../auth/Field';
import { focusField } from '../auth/focusField';
import { NewPasswordForm } from '../auth/NewPasswordForm';
import { useProfile } from '../auth/ProfileProvider';
import { useSessionState } from '../auth/SessionProvider';
import { DieColorPicker } from '../dice/DieColorPicker';
import { PageHeader } from '../layout/PageHeader';
import { useServices } from '../services/ServicesProvider';

const NAME_SAVED_MESSAGE = 'Tu nombre ya está en la crónica.';
const DELETED_MESSAGE = 'Tu cuenta y tu perfil se han borrado.';

export function Account() {
  const {
    auth,
    account,
    characters,
    campaigns,
    seats,
    dossiers,
    copilot,
    maps,
    dice,
    gameLog,
    assets,
    features,
  } = useServices();
  const { session, ready } = useSessionState();
  const { displayName, setDisplayName, dieColor, setDieColor } = useProfile();
  const [colorError, setColorError] = useState<string | null>(null);
  const [name, setName] = useState(displayName ?? '');
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [nameSaved, setNameSaved] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleted, setDeleted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => setName(displayName ?? ''), [displayName]);

  if (deleted) {
    return (
      <div class="page-narrow">
        <PageHeader title="Tu cuenta" />
        <p class="panel" role="status">
          {DELETED_MESSAGE}
        </p>
      </div>
    );
  }

  if (!features.accounts) {
    return (
      <div class="page-narrow">
        <PageHeader title="Tu cuenta" />
        <p class="panel" role="status">
          {UNCONFIGURED_MESSAGE}
        </p>
      </div>
    );
  }

  if (!ready) return <PageHeader title="Tu cuenta" />;

  if (!session) {
    return (
      <div class="page-narrow">
        <PageHeader title="Tu cuenta" />
        <p class="panel">
          La puerta está cerrada: <a href={withBase('/entrar')}>entra primero</a> para ver tu
          cuenta.
        </p>
      </div>
    );
  }

  const saveName = async (event: Event) => {
    event.preventDefault();
    setNameSaved(false);
    const found = validateDisplayName(name);
    setNameError(found);
    if (found) {
      focusField('display-name');
      return;
    }
    const trimmed = name.trim();
    setBusy(true);
    const result = await account.updateDisplayName(session.userId, trimmed);
    setBusy(false);
    if (result.ok) {
      setDisplayName(trimmed);
      setNameSaved(true);
    } else {
      setNameError(accountErrorMessage(result.error));
    }
  };

  const saveDieColor = async (id: string | null) => {
    setColorError(null);
    setBusy(true);
    const result = await account.updateDieColor(session.userId, id);
    setBusy(false);
    if (result.ok) setDieColor(id);
    else setColorError(accountErrorMessage(result.error));
  };

  const exportData = async () => {
    setExportError(null);
    setExporting(true);
    const result = await account.exportOwnData();
    if (!result.ok) {
      setExporting(false);
      setExportError(accountErrorMessage(result.error));
      return;
    }
    const stored = await characters.exportAll();
    if (!stored.ok) {
      setExporting(false);
      setExportError(characterErrorMessage(stored.error));
      return;
    }
    const joined = await campaigns.exportAll();
    if (!joined.ok) {
      setExporting(false);
      setExportError(campaignErrorMessage(joined.error));
      return;
    }
    const seated = await seats.exportMine();
    if (!seated.ok) {
      setExporting(false);
      setExportError(seatErrorMessage(seated.error));
      return;
    }
    const dossiered = await dossiers.exportMine();
    if (!dossiered.ok) {
      setExporting(false);
      setExportError(dossierErrorMessage(dossiered.error));
      return;
    }
    const proposed = await copilot.exportMine();
    if (!proposed.ok) {
      setExporting(false);
      setExportError(accountErrorMessage(proposed.error === 'network' ? 'network' : 'unknown'));
      return;
    }
    const logged = await gameLog.exportMine();
    if (!logged.ok) {
      setExporting(false);
      setExportError(accountErrorMessage(logged.error === 'network' ? 'network' : 'unknown'));
      return;
    }
    const sessioned = await gameLog.exportSessions();
    if (!sessioned.ok) {
      setExporting(false);
      setExportError(accountErrorMessage(sessioned.error === 'network' ? 'network' : 'unknown'));
      return;
    }
    const worn = await gameLog.exportWear();
    if (!worn.ok) {
      setExporting(false);
      setExportError(accountErrorMessage(worn.error === 'network' ? 'network' : 'unknown'));
      return;
    }
    const library = await maps.exportAll();
    if (!library.ok) {
      setExporting(false);
      setExportError(mapErrorMessage(library.error));
      return;
    }
    const rolled = await dice.exportMine();
    const secret = rolled.ok ? await dice.exportSecretsMine() : rolled;
    const files = secret.ok ? await assets.exportMine() : secret;
    setExporting(false);
    if (!rolled.ok) {
      setExportError(diceErrorMessage(rolled.error));
    } else if (!secret.ok) {
      setExportError(diceErrorMessage(secret.error));
    } else if (!files.ok) {
      setExportError(accountErrorMessage(files.error === 'network' ? 'network' : 'unknown'));
    } else {
      downloadJson(
        EXPORT_FILE_NAME,
        serializeOwnData(
          result.data,
          stored.value,
          joined.value,
          seated.value,
          dossiered.value,
          library.value,
          rolled.value,
          secret.value,
          files.value,
          proposed.value,
          logged.value,
          sessioned.value,
          worn.value,
        ),
      );
    }
  };

  const signOut = () => {
    clearLocalData(session.userId);
    return auth.signOut();
  };

  const deleteAccount = async (event: Event) => {
    event.preventDefault();
    setDeleteError(null);
    setBusy(true);
    const result = await account.deleteOwnAccount();
    setBusy(false);
    if (result.ok) {
      clearLocalData(session.userId);
      setDeleted(true);
    } else setDeleteError(accountErrorMessage(result.error));
  };

  return (
    <div class="page-narrow">
      <PageHeader title="Tu cuenta" lead={`Has entrado como ${session.email}.`} />

      <section class="section" aria-labelledby="name-heading">
        <h2 id="name-heading">Tu nombre en la mesa</h2>
        <form class="form" noValidate onSubmit={saveName}>
          <Field
            id="display-name"
            label="Nombre visible"
            type="text"
            value={name}
            autocomplete="nickname"
            error={nameError}
            maxLength={MAX_DISPLAY_NAME_LENGTH}
            onInput={setName}
          />
          <div role="status">
            {nameSaved ? <p class="form-status">{NAME_SAVED_MESSAGE}</p> : null}
          </div>
          <button class="button" type="submit" disabled={busy}>
            Guardar nombre
          </button>
        </form>
      </section>

      <section class="section" aria-labelledby="dice-heading">
        <h2 id="dice-heading">Tus dados</h2>
        <p>Toda la mesa verá tus tiradas con este color.</p>
        <DieColorPicker value={dieColor} disabled={busy} onChange={saveDieColor} />
        <div role="alert">{colorError ? <p class="form-error">{colorError}</p> : null}</div>
      </section>

      <section class="section" aria-labelledby="password-heading">
        <h2 id="password-heading">Cambiar contraseña</h2>
        <NewPasswordForm
          save={(password) => auth.updatePassword(password)}
          savedMessage={PASSWORD_CHANGED_MESSAGE}
        />
      </section>

      <section class="section" aria-labelledby="data-heading">
        <h2 id="data-heading">Tus datos</h2>
        <p>Descarga un archivo con tu email y tu perfil.</p>
        <div role="alert">{exportError ? <p class="form-error">{exportError}</p> : null}</div>
        <button class="button" type="button" disabled={exporting} onClick={exportData}>
          Descargar mis datos
        </button>
      </section>

      <section class="section" aria-labelledby="session-heading">
        <h2 id="session-heading">Sesión</h2>
        <button class="button button-quiet" type="button" onClick={signOut}>
          Salir
        </button>
      </section>

      <section class="section section-danger" aria-labelledby="delete-heading">
        <h2 id="delete-heading">Borrar mi cuenta</h2>
        <p>Se borran tu cuenta y tu perfil al instante. No se puede deshacer.</p>
        <form class="form" onSubmit={deleteAccount}>
          <Field
            id="delete-confirmation"
            label={`Escribe ${DELETE_CONFIRMATION} para confirmar`}
            type="text"
            value={typed}
            autocomplete="off"
            error={undefined}
            onInput={setTyped}
          />
          <div role="alert">{deleteError ? <p class="form-error">{deleteError}</p> : null}</div>
          <button class="button" type="submit" disabled={busy || !isDeleteConfirmed(typed)}>
            Borrar mi cuenta
          </button>
        </form>
      </section>
    </div>
  );
}
