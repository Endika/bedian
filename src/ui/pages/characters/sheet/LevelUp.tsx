import { useEffect, useMemo, useReducer, useRef, useState } from 'preact/hooks';
import { useLocation, useRoute } from 'preact-iso';
import { planOf, previewLevelUp, stepReady } from '../../../../application/character/levelUp/plan';
import {
  createLevelUpReducer,
  initialLevelUpState,
  type LevelUpStep,
} from '../../../../application/character/levelUp/state';
import {
  experienceMissing,
  RELOAD_HINT,
  RELOADED,
} from '../../../../application/character/sheet/messages';
import { saveCharacter } from '../../../../application/character/sheet/save';
import { issueMessage } from '../../../../application/character/wizard/issueMessages';
import { formatNumber } from '../../../../application/compendium/format';
import { afterLevelUp } from '../../../../application/navigation/paths';
import type { ClassAdvancementOption } from '../../../../domain/character/Advancement';
import type { Character } from '../../../../domain/character/Character';
import { deriveStats } from '../../../../domain/character/deriveStats';
import { levelUpOptions } from '../../../../domain/character/levelUp';
import { isUuid } from '../../../../domain/shared/uuid';
import { PageHeader } from '../../../layout/PageHeader';
import { Facts } from '../../compendium/parts';
import { SignedIn } from '../SignedIn';
import {
  ClassPick,
  Features,
  HitPoints,
  Masteries,
  Spells,
  type StepContext,
  SubclassPick,
} from './LevelUpSteps';
import { LoadedCharacter, type Opened } from './LoadedCharacter';
import './sheet.css';

const TITLES: Readonly<Record<LevelUpStep, string>> = {
  class: 'Clase',
  'hit-points': 'Puntos de golpe',
  subclass: 'Subclase',
  features: 'Elecciones',
  masteries: 'Maestrías',
  spells: 'Conjuros',
  review: 'Revisión',
};

const BODIES: Readonly<
  Record<Exclude<LevelUpStep, 'review'>, (context: StepContext) => preact.JSX.Element>
> = {
  class: ClassPick,
  'hit-points': HitPoints,
  subclass: SubclassPick,
  features: Features,
  masteries: Masteries,
  spells: Spells,
};

/** Where the page goes back to: the table it was opened from, or the sheet. */
type Back = { readonly href: string; readonly label: string };

function Blocked({ back, message }: { readonly back: Back; readonly message: string }) {
  return (
    <>
      <PageHeader title="Subir de nivel" />
      <p class="panel" role="status">
        {message}
      </p>
      <p>
        <a class="cta" href={back.href}>
          {back.label}
        </a>
      </p>
    </>
  );
}

function Review({
  context,
  onSave,
  saving,
}: {
  context: StepContext;
  onSave: (result: Character) => void;
  saving: boolean;
}) {
  const { character, profile, state, plan } = context;
  const result = useMemo(
    () => previewLevelUp(character, state, plan, profile),
    [character, state, plan, profile],
  );
  const gender = character.grammaticalGender;
  const before = deriveStats(character, profile);
  const after = result.ok ? deriveStats(result.character, profile) : null;
  return (
    <>
      {after === null ? null : (
        <Facts
          facts={[
            ['Nivel', `${before.totalLevel} → ${after.totalLevel}`],
            [
              'Puntos de golpe máximos',
              `${formatNumber(before.maxHitPoints)} → ${formatNumber(after.maxHitPoints)}`,
            ],
          ]}
        />
      )}
      {result.ok ? null : (
        <section class="wz-issues" aria-labelledby="levelup-issues">
          <h3 id="levelup-issues">Antes de subir de nivel</h3>
          <ul>
            {result.issues.map((found, index) => (
              <li key={`${found.code}-${found.subject}-${index}`} class="wz-error">
                {issueMessage(found, profile, gender)}
              </li>
            ))}
          </ul>
        </section>
      )}
      <button
        type="button"
        class="button"
        disabled={!result.ok || saving}
        onClick={result.ok ? () => onSave(result.character) : undefined}
      >
        {saving ? 'Guardando…' : 'Subir de nivel'}
      </button>
    </>
  );
}

function Flow({ profile, stored, repository, reload, reloaded }: Opened) {
  const { route, query } = useLocation();
  const { character } = stored;
  const { mesa } = query;
  const back: Back = {
    href: afterLevelUp(character.id, mesa),
    label: isUuid(mesa) ? 'Volver a la mesa' : 'Volver a la ficha',
  };
  const options = useMemo(() => levelUpOptions(character, profile), [character, profile]);
  const reducer = useMemo(
    () =>
      createLevelUpReducer(
        character,
        (classId) =>
          options.classes.find((option) => option.classId === classId) as ClassAdvancementOption,
      ),
    [character, options],
  );
  const [state, dispatch] = useReducer(reducer, initialLevelUpState(character));
  const [failure, setFailure] = useState<{ message: string; conflict: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(!reloaded);
  const [announcement, setAnnouncement] = useState('');
  const plan = planOf(options, state, character);
  const { step } = state;
  const index = plan.steps.indexOf(step);
  const next = plan.steps[index + 1];
  const previous = plan.steps[index - 1];

  useEffect(() => {
    if (first.current) first.current = false;
    else heading.current?.focus();
  }, [step]);

  useEffect(() => {
    if (reloaded) setAnnouncement(RELOADED);
  }, [reloaded]);

  if (options.blocked !== null) {
    return (
      <Blocked
        back={back}
        message={
          options.blocked === 'max-level'
            ? 'Has llegado al nivel máximo: no hay más peldaños que subir.'
            : `Aún no toca: te ${experienceMissing((options.xpRequired as number) - character.xp)} para subir de nivel.`
        }
      />
    );
  }

  const context: StepContext = {
    character,
    profile,
    state,
    plan,
    options: options.classes,
    dispatch,
  };
  const save = async (leveled: Character) => {
    setSaving(true);
    setFailure(null);
    const outcome = await saveCharacter(repository, leveled, stored.updatedAt);
    if (outcome.kind === 'saved') {
      route(back.href);
    } else {
      setSaving(false);
      setFailure({ message: outcome.message, conflict: outcome.kind === 'conflict' });
    }
  };

  return (
    <>
      <PageHeader
        title="Subir de nivel"
        lead={`Elige cómo crece ${character.name} en este nivel.`}
      />
      <p class="visually-hidden" role="status">
        {announcement}
      </p>
      <section class="wz-main" aria-labelledby="levelup-heading">
        <p class="wz-hint">
          {plan.option === null ? 'Paso 1' : `Paso ${index + 1} de ${plan.steps.length}`}
        </p>
        <h2 id="levelup-heading" tabIndex={-1} ref={heading}>
          {TITLES[step]}
        </h2>
        {step === 'review' ? (
          <Review context={context} onSave={save} saving={saving} />
        ) : (
          BODIES[step](context)
        )}
        {failure === null ? null : (
          <div class="form-error" role="alert">
            <p>{failure.message}</p>
            {failure.conflict ? (
              <button type="button" class="button button-quiet" onClick={reload}>
                {RELOAD_HINT}
              </button>
            ) : null}
          </div>
        )}
        <div class="wz-nav">
          {previous === undefined ? (
            <a class="button button-quiet" href={back.href}>
              Cancelar
            </a>
          ) : (
            <button
              type="button"
              class="button button-quiet"
              onClick={() => dispatch({ type: 'go', step: previous })}
            >
              Atrás
            </button>
          )}
          {next === undefined ? null : (
            <button
              type="button"
              class="button"
              disabled={!stepReady(step, state, plan, profile)}
              onClick={() => dispatch({ type: 'go', step: next })}
            >
              Siguiente: {TITLES[next]}
            </button>
          )}
        </div>
      </section>
    </>
  );
}

export function CharacterLevelUp() {
  const { id } = useRoute().params as { id: string };
  return (
    <SignedIn title="Subir de nivel" purpose="subir de nivel a tu personaje">
      {() => (
        <LoadedCharacter id={id} title="Subir de nivel">
          {(opened) => <Flow {...opened} />}
        </LoadedCharacter>
      )}
    </SignedIn>
  );
}
