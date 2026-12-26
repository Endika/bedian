import { useRef, useState } from 'preact/hooks';
import { dossierErrorMessage } from '../../../application/campaign/dossier/dossierMessages';
import {
  firstRequired,
  firstWarning,
  liveFieldError,
  requiredKeys,
  touchKey,
  warningsKey,
} from '../../../application/campaign/dossier/dossierSaveCheck';
import type { DossierPending } from '../../../application/campaign/dossier/dossierStatus';
import { cleanedNotice } from '../../../application/campaign/dossier/linkMessages';
import { overwriteDossier } from '../../../application/campaign/dossier/overwriteDossier';
import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import { type DossierIssue, parseDossier } from '../../../domain/campaign/dossier/parseDossier';
import { useServices } from '../../services/ServicesProvider';
import { WARNINGS_TITLE_ID } from './SaveWarnings';
import type { LiveErrors } from './SectionEditor';

const SAVED_MESSAGE = 'Dosier guardado.';
const NOT_SAVED_MESSAGE = 'No se ha guardado: revisa el campo marcado.';

export const SAVE_ID = 'dossier-save';
export const FAILURE_ID = 'dossier-failure';

type Options = {
  campaignId: string;
  draft: Dossier;
  pending: readonly DossierPending[];
  version: number;
  announce(text: string): void;
  focusOn(id: string): void;
  goToEntry(entry: DossierPending): void;
  onSaved(dossier: Dossier, version: number): void;
};

export function useDossierSave({
  campaignId,
  draft,
  pending,
  version,
  announce,
  focusOn,
  goToEntry,
  onSaved,
}: Options) {
  const { dossiers } = useServices();
  const [saving, setSaving] = useState(false);
  const [issue, setIssue] = useState<DossierIssue | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [conflict, setConflict] = useState<{ dossier: Dossier; saved: string } | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [touched, setTouched] = useState<ReadonlySet<string>>(() => new Set());
  /** Warnings already told do not stop a save again. */
  const told = useRef<string | null>(null);

  const attempt = async () => {
    const parsed = parseDossier(draft);
    if (!parsed.ok) {
      setIssue(parsed.issue);
      setFailure(null);
      setReviewing(false);
      announce(NOT_SAVED_MESSAGE);
      setTouched((now) => new Set([...now, ...requiredKeys(pending)]));
      const blocking = firstRequired(pending);
      if (blocking) goToEntry(blocking);
      return;
    }
    const noted = warningsKey(pending);
    if (noted !== '' && noted !== told.current) {
      setReviewing(true);
      announce('');
      focusOn(WARNINGS_TITLE_ID);
      return;
    }
    setReviewing(false);
    setFailure(null);
    announce('');
    setSaving(true);
    const result = await dossiers.save(campaignId, parsed.dossier, version);
    setSaving(false);
    const message = [SAVED_MESSAGE, cleanedNotice(draft, parsed.cleaned)].filter(Boolean).join(' ');
    if (result.ok) {
      onSaved(parsed.dossier, result.value);
      announce(message);
    } else if (result.error === 'conflict')
      setConflict({ dossier: parsed.dossier, saved: message });
    else setFailure(dossierErrorMessage(result.error));
  };

  const live: LiveErrors = {
    error: (itemId, field, path) => liveFieldError(pending, touched, { itemId, field }, path),
    touch: (itemId, field) =>
      setTouched((now) =>
        now.has(touchKey(itemId, field)) ? now : new Set(now).add(touchKey(itemId, field)),
      ),
  };

  return {
    saving,
    issue,
    failure,
    live,
    reviewing,
    conflicting: conflict !== null,
    attempt,
    forget() {
      setReviewing(false);
      setIssue(null);
      setFailure(null);
    },
    review() {
      setReviewing(false);
      goToEntry(firstWarning(pending)!);
    },
    acceptWarnings() {
      told.current = warningsKey(pending);
      focusOn(SAVE_ID);
    },
    async overwrite() {
      const { dossier: mine, saved: message } = conflict as NonNullable<typeof conflict>;
      setConflict(null);
      setSaving(true);
      const result = await overwriteDossier(dossiers, campaignId, mine);
      setSaving(false);
      if (result.ok) {
        onSaved(mine, result.value);
        announce(message);
        focusOn(SAVE_ID);
      } else {
        setFailure(dossierErrorMessage(result.error));
        focusOn(FAILURE_ID);
      }
    },
  };
}
