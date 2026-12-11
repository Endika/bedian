import { useEffect, useMemo, useReducer, useRef, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { UNCONFIGURED_MESSAGE } from '../../../application/auth/messages';
import { characterErrorMessage } from '../../../application/character/messages';
import { withProfileCheck } from '../../../application/character/profileChecked';
import { buildCharacter } from '../../../application/character/wizard/build';
import { clearedMessage } from '../../../application/character/wizard/cleared';
import {
  initialState,
  type StepId,
  type WizardDraft,
  type WizardState,
} from '../../../application/character/wizard/draft';
import {
  clearDraft,
  readDraft,
  saveDraft,
} from '../../../application/character/wizard/draftStorage';
import { previewDraft } from '../../../application/character/wizard/preview';
import { createWizardReducer } from '../../../application/character/wizard/reducer';
import {
  STEP_TITLES,
  stepOfIssue,
  stepStatuses,
  stepsFor,
} from '../../../application/character/wizard/steps';
import { isError, validateDraft } from '../../../application/character/wizard/validate';
import { required } from '../../../application/compendium/required';
import { withBase } from '../../../application/navigation/paths';
import { browserStorage } from '../../../application/theme/theme';
import type { Character } from '../../../domain/character/Character';
import type { RuleProfile } from '../../../domain/rules/RuleProfile';
import { useSessionState } from '../../auth/SessionProvider';
import { PageHeader } from '../../layout/PageHeader';
import { useServices } from '../../services/ServicesProvider';
import { useLoad } from '../compendium/useLoad';
import { AbilitiesStep } from './AbilitiesStep';
import { ClassStep } from './ClassStep';
import { EquipmentStep } from './EquipmentStep';
import { IdentityStep } from './IdentityStep';
import { IssueList } from './IssueList';
import { OriginStep } from './OriginStep';
import { ProficienciesStep } from './ProficienciesStep';
import { SheetPanel } from './SheetPanel';
import { SpellsStep } from './SpellsStep';
import { StepIndicator } from './StepIndicator';
import type { StepProps } from './stepProps';

const TITLE = 'Nuevo personaje';
const LEAD =
  'Unos pocos pasos para dar vida a quien te acompañará en Eriodor. Puedes volver atrás cuando quieras: no se pierde nada.';
const PROFILE_ERROR =
  'Los cuervos mensajeros no llegan: no se han podido abrir las reglas del asistente. Inténtalo de nuevo.';
const CREATE_CONFLICT =
  'Ese pergamino ya está en el archivo con otra letra: un personaje con este mismo identificador se guardó antes con otros datos. Puedes guardar este como un personaje nuevo.';
const CORRUPT_DRAFT =
  'Tu borrador estaba emborronado y no se ha podido leer: empezamos con una hoja nueva.';

const BODIES: Readonly<Record<StepId, (props: StepProps) => preact.JSX.Element>> = {
  class: ClassStep,
  origin: OriginStep,
  abilities: AbilitiesStep,
  proficiencies: ProficienciesStep,
  equipment: EquipmentStep,
  spells: SpellsStep,
  identity: IdentityStep,
};

function restore(
  random: { seed(): number; characterId(): string },
  userId: string,
): {
  state: WizardState;
  corrupt: boolean;
} {
  const read = readDraft(browserStorage(), userId);
  return read.kind === 'found'
    ? { state: read.state, corrupt: false }
    : {
        state: initialState(random.seed(), random.characterId()),
        corrupt: read.kind === 'corrupt',
      };
}

function Wizard({ profile, userId }: { readonly profile: RuleProfile; readonly userId: string }) {
  const { characters, random } = useServices();
  const { route } = useLocation();
  const [restored] = useState(() => restore(random, userId));
  const reducer = useMemo(() => createWizardReducer(profile), [profile]);
  const [state, dispatch] = useReducer(reducer, restored.state);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  const { draft } = state;
  const steps = stepsFor(draft, profile);
  const step = steps.includes(state.step) ? state.step : required(steps, 0);
  const index = steps.indexOf(step);
  const issues = useMemo(() => validateDraft(draft, profile), [draft, profile]);
  const preview = useMemo(() => previewDraft(draft, profile), [draft, profile]);
  const statuses = stepStatuses({ ...state, step }, steps, issues);
  const here = issues.filter((found) => stepOfIssue(found, steps) === step);
  const blocked = issues.some(isError);
  const guarded = useMemo(() => withProfileCheck(characters, profile), [characters, profile]);

  useEffect(() => saveDraft(browserStorage(), state, userId), [state]);
  useEffect(() => {
    if (first.current) first.current = false;
    else heading.current?.focus();
  }, [step]);

  const go = (target: StepId) => dispatch({ type: 'go', step: target });
  const Body = BODIES[step];
  const props: StepProps = { profile, draft, dispatch };

  const submit = async (target: WizardDraft) => {
    if (saving) return;
    setSaving(true);
    setSaveError(null);
    setConflict(false);
    const character = buildCharacter(target, profile) as Character;
    const result = await guarded.create(character, profile.id);
    if (result.ok) {
      clearDraft(browserStorage());
      route(withBase(`/personajes/${character.id}`));
    } else {
      setSaving(false);
      setConflict(result.error === 'conflict');
      setSaveError(
        result.error === 'conflict' ? CREATE_CONFLICT : characterErrorMessage(result.error),
      );
    }
  };

  const saveAsNew = () => {
    const characterId = random.characterId();
    dispatch({ type: 'set-character-id', characterId });
    return submit({ ...draft, characterId });
  };

  return (
    <>
      <PageHeader title={TITLE} lead={LEAD} />
      {restored.corrupt ? (
        <p class="panel" role="status">
          {CORRUPT_DRAFT}
        </p>
      ) : null}
      <p class={state.cleared === null ? 'visually-hidden' : 'panel'} role="status">
        {state.cleared === null ? '' : clearedMessage(state.cleared)}
      </p>
      <StepIndicator steps={steps} statuses={statuses} onGo={go} />
      <p class="visually-hidden" role="status">
        Paso {index + 1} de {steps.length}: {STEP_TITLES[step]}
      </p>
      <div class="wz-layout">
        <section class="wz-main" aria-labelledby="step-heading">
          <h2 id="step-heading" tabIndex={-1} ref={heading}>
            {index + 1}. {STEP_TITLES[step]}
          </h2>
          <Body {...props} />
          {step === 'identity' ? (
            <>
              <SheetPanel profile={profile} draft={draft} preview={preview} detailed />
              <IssueList
                id="all-issues"
                heading="Antes de guardar"
                issues={issues}
                profile={profile}
                steps={steps}
                gender={draft.gender}
                onGo={go}
              />
            </>
          ) : (
            <IssueList
              id="step-issues"
              heading="Para completar este paso"
              issues={here}
              profile={profile}
              steps={steps}
              gender={draft.gender}
            />
          )}
          {saveError === null ? null : (
            <p class="form-error" role="alert">
              {saveError}
            </p>
          )}
          {conflict ? (
            <button type="button" class="button button-quiet" disabled={saving} onClick={saveAsNew}>
              Guardar como personaje nuevo
            </button>
          ) : null}
          <div class="wz-nav">
            {index > 0 ? (
              <button
                type="button"
                class="button button-quiet"
                onClick={() => go(required(steps, index - 1))}
              >
                Atrás
              </button>
            ) : null}
            {index < steps.length - 1 ? (
              <button type="button" class="button" onClick={() => go(required(steps, index + 1))}>
                Siguiente: {STEP_TITLES[required(steps, index + 1)]}
              </button>
            ) : (
              <button
                type="button"
                class="button"
                disabled={blocked || saving}
                onClick={() => submit(draft)}
              >
                {saving ? 'Guardando…' : 'Guardar personaje'}
              </button>
            )}
          </div>
        </section>
        <aside class="wz-aside" aria-label="Tu ficha">
          <h2>Tu ficha</h2>
          <button
            type="button"
            class="wz-aside-toggle button button-quiet"
            aria-expanded={panelOpen}
            aria-controls="sheet-panel"
            onClick={() => setPanelOpen(!panelOpen)}
          >
            {panelOpen ? 'Ocultar ficha' : 'Ver ficha'}
          </button>
          <div id="sheet-panel" class="wz-aside-body" data-open={panelOpen}>
            <SheetPanel profile={profile} draft={draft} preview={preview} />
          </div>
        </aside>
      </div>
    </>
  );
}

function ProfileGate({ userId }: { readonly userId: string }) {
  const { profiles } = useServices();
  const { state, retry } = useLoad(() => profiles.load(), [profiles]);
  if (state.status === 'ready') return <Wizard profile={state.data} userId={userId} />;
  if (state.status === 'failed') {
    return (
      <>
        <PageHeader title={TITLE} />
        <div class="compendium-notice" role="alert">
          <p>{PROFILE_ERROR}</p>
          <button type="button" class="cta" onClick={retry}>
            Reintentar
          </button>
        </div>
      </>
    );
  }
  return (
    <>
      <PageHeader title={TITLE} />
      <p class="compendium-notice" role="status">
        Abriendo el libro de reglas…
      </p>
    </>
  );
}

export function CharacterWizard() {
  const { features } = useServices();
  const { session, ready } = useSessionState();
  if (!features.accounts) {
    return (
      <div class="page-narrow">
        <PageHeader title={TITLE} />
        <p class="panel" role="status">
          {UNCONFIGURED_MESSAGE}
        </p>
      </div>
    );
  }
  if (!ready) return <PageHeader title={TITLE} />;
  if (!session) {
    return (
      <div class="page-narrow">
        <PageHeader title={TITLE} />
        <p class="panel">
          La puerta está cerrada: <a href={withBase('/entrar')}>entra primero</a> para crear tu
          personaje.
        </p>
      </div>
    );
  }
  return <ProfileGate userId={session.userId} />;
}
