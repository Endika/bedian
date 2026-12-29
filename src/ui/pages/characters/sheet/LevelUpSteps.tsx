import { whyBarred } from '../../../../application/character/levelUp/barredClasses';
import {
  bumped,
  currentScores,
  increaseRule,
  spentOf,
} from '../../../../application/character/levelUp/increases';
import type { LevelUpPlan } from '../../../../application/character/levelUp/plan';
import { grantedSpellIds, spellChoicesOf } from '../../../../application/character/levelUp/plan';
import {
  definitionOf,
  featureNameOf,
  picksOf,
  type RequestView,
  requestKey,
  requestView,
} from '../../../../application/character/levelUp/requests';
import { hitPointSeed } from '../../../../application/character/levelUp/rollSeed';
import type { LevelUpAction, LevelUpState } from '../../../../application/character/levelUp/state';
import { masteryLine } from '../../../../application/character/masteryLine';
import { genderedName, nameOfSubject } from '../../../../application/character/wizard/names';
import { nameOf } from '../../../../application/compendium/format';
import { byLabel } from '../../../../application/compendium/normalize';
import type {
  BarredClass,
  ClassAdvancementOption,
  FeatureChoiceRequest,
} from '../../../../domain/character/Advancement';
import type { Character } from '../../../../domain/character/Character';
import { rollHitPoints } from '../../../../domain/character/levelUp';
import type { RuleProfile, Subclass, Weapon } from '../../../../domain/rules/RuleProfile';
import { sum } from '../../../../domain/shared/lists';
import { seededRng } from '../../../../domain/shared/seededRng';
import { RichText } from '../../compendium/RichText';
import { ChoiceGroup, MultiChoice } from '../controls';
import { spellOptions } from '../SpellsStep';

export interface StepContext {
  readonly character: Character;
  readonly profile: RuleProfile;
  readonly state: LevelUpState;
  readonly plan: LevelUpPlan;
  readonly options: readonly ClassAdvancementOption[];
  readonly barred: readonly BarredClass[];
  readonly dispatch: (action: LevelUpAction) => void;
}

export function ClassPick({ character, profile, state, options, barred, dispatch }: StepContext) {
  const nameOfClass = (classId: string) =>
    genderedName(definitionOf(profile, classId).name, character.grammaticalGender);
  const open = options.map((option) => ({
    id: option.classId,
    label: nameOfClass(option.classId),
    note: option.isNew ? 'Clase nueva' : undefined,
    detail: option.isNew
      ? 'Empiezas esta clase en el nivel 1.'
      : `Pasa al nivel ${option.newLevel} de la clase.`,
  }));
  const shut = barred.map((one) => ({
    id: one.classId,
    label: nameOfClass(one.classId),
    detail: whyBarred(one, nameOfClass),
    disabled: true,
  }));
  return (
    <ChoiceGroup
      legend="¿En qué clase subes?"
      name="levelup-class"
      hint="Puedes seguir con una clase que ya tienes o, si cumples sus requisitos, abrir un camino nuevo."
      value={state.classId}
      options={[...byLabel(open), ...byLabel(shut)]}
      onChange={(classId) => dispatch({ type: 'select-class', classId })}
    />
  );
}

export function HitPoints({ character, plan, state, dispatch }: StepContext) {
  const option = plan.option as ClassAdvancementOption;
  const { hitPoints } = state;
  const rolled = hitPoints !== null && hitPoints.kind === 'roll';
  const levelReached = sum(character.classes.map(({ level }) => level)) + 1;
  return (
    <section class="wz-group">
      <h3>Puntos de golpe</h3>
      <p class="wz-hint">
        Cada nivel suma puntos de golpe, más tu modificador de Constitución: el valor fijo de tu
        clase, o lo que salga al tirar el dado de golpe (d{option.hitDie}). Una vez tirado, el dado
        no se repite.
      </p>
      <div class="sheet-actions">
        <button
          type="button"
          class="button button-quiet"
          aria-pressed={hitPoints !== null && hitPoints.kind === 'fixed'}
          aria-disabled={rolled}
          onClick={() => {
            if (!rolled) dispatch({ type: 'set-hit-points', choice: { kind: 'fixed' } });
          }}
        >
          Valor fijo: {option.fixedHitPoints}
        </button>
        <button
          type="button"
          class="button button-quiet"
          aria-disabled={rolled}
          onClick={() =>
            dispatch({
              type: 'set-hit-points',
              choice: rollHitPoints(
                option.hitDie,
                seededRng(hitPointSeed(character.id, levelReached)),
              ),
            })
          }
        >
          Tirar el d{option.hitDie}
        </button>
      </div>
      <p class="sheet-roll" role="status">
        {hitPoints === null ? 'Aún no has elegido.' : null}
        {hitPoints !== null && hitPoints.kind === 'fixed'
          ? `Has elegido el valor fijo: ${option.fixedHitPoints}.`
          : null}
        {rolled ? (
          <>
            <span class="wz-die" aria-hidden="true">
              {hitPoints.value}
            </span>{' '}
            Has sacado un {hitPoints.value} en el d{option.hitDie}.
          </>
        ) : null}
      </p>
    </section>
  );
}

export function SubclassPick({ character, profile, state, plan, dispatch }: StepContext) {
  const option = plan.option as ClassAdvancementOption;
  const definition = definitionOf(profile, option.classId);
  const gender = character.grammaticalGender;
  return (
    <ChoiceGroup
      legend="Subclase"
      name="levelup-subclass"
      hint="Es la especialidad que da forma a tu clase a partir de ahora."
      value={state.subclassId}
      options={byLabel(
        option.subclasses.map(({ subclassId }) => {
          const subclass = definition.subclasses.filter(
            ({ id }) => id === subclassId,
          )[0] as Subclass;
          return {
            id: subclassId,
            label: genderedName(subclass.name, gender),
            extra: (
              <details class="wz-more">
                <summary>Rasgos de {genderedName(subclass.name, gender)}</summary>
                {subclass.features
                  .filter(({ level }) => level <= option.newLevel)
                  .map((feature) => (
                    <div key={feature.id}>
                      <h4>{feature.name}</h4>
                      <RichText text={feature.description} />
                    </div>
                  ))}
              </details>
            ),
          };
        }),
      )}
      onChange={(subclassId) =>
        dispatch({
          type: 'select-subclass',
          subclassId,
          granted: grantedSpellIds(character, option, subclassId, state.picks, profile),
        })
      }
    />
  );
}

function IncreaseStepper({
  feat,
  character,
  state,
  profile,
  dispatch,
}: Pick<StepContext, 'character' | 'state' | 'profile' | 'dispatch'> & {
  readonly feat: RuleProfile['feats'][number];
}) {
  const rule = increaseRule(feat, profile);
  if (rule === null) return null;
  const scores = currentScores(character, profile);
  const increases = Object.hasOwn(state.featDetails, feat.id)
    ? (state.featDetails[feat.id] as { abilityIncreases: Record<string, number> }).abilityIncreases
    : {};
  return (
    <fieldset class="wz-group">
      <legend>Reparto de puntos: {feat.name}</legend>
      <p class="wz-hint">
        Reparte {rule.total} {rule.total === 1 ? 'punto' : 'puntos'}, como mucho {rule.perAbility}{' '}
        en cada característica. Ninguna puede pasar de {rule.scoreMaximum}.
      </p>
      <p class="wz-count" role="status">
        Puntos repartidos: {spentOf(increases)} de {rule.total}
      </p>
      <ul class="sheet-increases">
        {rule.abilityIds.map((abilityId) => {
          const name = nameOf(profile.abilities, abilityId);
          const value = Object.hasOwn(increases, abilityId) ? (increases[abilityId] as number) : 0;
          const bump = (delta: 1 | -1) =>
            dispatch({ type: 'bump-increase', feat, rule, abilityId, delta, scores });
          return (
            <li key={abilityId}>
              <span>
                {name} <small>(ahora {scores[abilityId]})</small>
              </span>
              <span class="wz-stepper">
                <button
                  type="button"
                  class="button button-quiet"
                  aria-label={`Quitar un punto de ${name}`}
                  aria-disabled={bumped(increases, rule, abilityId, -1, scores) === increases}
                  onClick={() => bump(-1)}
                >
                  −
                </button>
                <strong>
                  <span class="visually-hidden">Puntos en {name}: </span>
                  {value}
                </strong>
                <button
                  type="button"
                  class="button button-quiet"
                  aria-label={`Sumar un punto a ${name}`}
                  aria-disabled={bumped(increases, rule, abilityId, 1, scores) === increases}
                  onClick={() => bump(1)}
                >
                  +
                </button>
              </span>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

function Request({ view, context }: { readonly view: RequestView; readonly context: StepContext }) {
  const { profile, state, dispatch } = context;
  const { request } = view;
  const legend = featureNameOf(profile, request.featureId);
  const name = `levelup-${requestKey(request)}`;
  const picked = picksOf(state.picks, request);
  const toggle = (id: string) =>
    dispatch({
      type: 'toggle-pick',
      featureId: request.featureId,
      choiceId: request.choice.id,
      id,
    });
  if (view.kind === 'feat') {
    const choices = [...view.feats, ...view.alternatives];
    const feat = view.feats.find(({ id }) => picked.includes(id));
    return (
      <>
        <ChoiceGroup
          legend={legend}
          name={name}
          hint="Elige una dote. Las que piden elecciones propias, como conjuros o competencias, aún no se pueden tomar al subir de nivel."
          value={picked.length === 0 ? null : (picked[0] as string)}
          options={byLabel(
            choices.map((choice) => ({
              id: choice.id,
              label: choice.name,
              detail: choice.description,
            })),
          )}
          onChange={(id) =>
            dispatch({
              type: 'set-pick',
              featureId: request.featureId,
              choiceId: request.choice.id,
              ids: [id],
            })
          }
        />
        {feat === undefined ? null : <IncreaseStepper feat={feat} {...context} />}
      </>
    );
  }
  const options =
    view.kind === 'options'
      ? view.options.map((option) => ({
          id: option.id,
          label: option.name,
          detail: option.description,
        }))
      : byLabel(
          view.offered.map((id) => ({
            id,
            label: nameOf(view.kind === 'skill' ? profile.skills : profile.languages, id),
          })),
        );
  return (
    <MultiChoice
      legend={legend}
      name={name}
      hint={`Elige ${request.count}.`}
      options={options}
      selected={picked}
      max={request.count}
      counter={request.count === 1 ? 'Elegido' : 'Elegidos'}
      compact={view.kind !== 'options'}
      onToggle={toggle}
    />
  );
}

export function Features(context: StepContext) {
  const { character, profile, state, plan, dispatch } = context;
  const option = plan.option as ClassAdvancementOption;
  const grant = option.multiclass;
  const gender = character.grammaticalGender;
  return (
    <>
      {plan.requests.map((request: FeatureChoiceRequest) => (
        <Request
          key={requestKey(request)}
          view={requestView(request, option, character, profile, state.picks)}
          context={context}
        />
      ))}
      {grant === null || grant.skills.count === 0 ? null : (
        <MultiChoice
          legend={`Habilidades de ${genderedName(definitionOf(profile, option.classId).name, gender)}`}
          name="levelup-multiclass-skills"
          hint={`Al abrir esta clase, elige ${grant.skills.count}.`}
          options={byLabel(
            grant.skills.skillIds.map((id) => ({ id, label: nameOf(profile.skills, id) })),
          )}
          selected={state.multiclass.skillIds}
          max={grant.skills.count}
          counter="Habilidades elegidas"
          compact
          onToggle={(id) => dispatch({ type: 'toggle-multiclass', field: 'skillIds', id })}
        />
      )}
      {grant === null || grant.tools.count === 0 ? null : (
        <MultiChoice
          legend="Herramientas de la clase nueva"
          name="levelup-multiclass-tools"
          hint={`Al abrir esta clase, elige ${grant.tools.count}.`}
          options={byLabel(
            grant.tools.toolIds.map((id) => ({
              id,
              label: nameOfSubject(profile, id, null),
            })),
          )}
          selected={state.multiclass.toolIds}
          max={grant.tools.count}
          counter="Herramientas elegidas"
          compact
          onToggle={(id) => dispatch({ type: 'toggle-multiclass', field: 'toolIds', id })}
        />
      )}
    </>
  );
}

export function Masteries({ profile, state, plan, dispatch }: StepContext) {
  const { weaponMasteries } = plan.option as ClassAdvancementOption;
  return (
    <MultiChoice
      legend="Maestría con armas"
      name="levelup-masteries"
      hint="Con estas armas puedes usar su propiedad de maestría."
      options={byLabel(
        weaponMasteries.weaponIds.map((id) => {
          const weapon = profile.weapons.find((candidate) => candidate.id === id) as Weapon;
          return {
            id,
            label: weapon.name,
            detail: masteryLine(profile, weapon),
          };
        }),
      )}
      selected={state.weaponMasteries}
      max={weaponMasteries.count}
      counter="Armas elegidas"
      onToggle={(id) => dispatch({ type: 'toggle-mastery', id })}
    />
  );
}

export function Spells({ profile, state, plan, character, dispatch }: StepContext) {
  const limits = plan.spells as NonNullable<LevelUpPlan['spells']>;
  const granted = grantedSpellIds(
    character,
    plan.option as ClassAdvancementOption,
    state.subclassId,
    state.picks,
    profile,
  );
  const { cantrips, spells } = spellChoicesOf(profile, limits, granted);
  const own = Object.hasOwn(state.spells.byClass, limits.classId)
    ? state.spells.byClass[limits.classId]
    : undefined;
  const kept = Object.hasOwn(character.spells.byClass, limits.classId)
    ? (character.spells.byClass[limits.classId] as { spellbookIds: readonly string[] }).spellbookIds
    : [];
  const select = (list: 'cantripIds' | 'preparedIds' | 'spellbookIds') => (id: string) =>
    dispatch({ type: 'toggle-spell', classId: limits.classId, list, id });
  const ids = (list: 'cantripIds' | 'preparedIds' | 'spellbookIds'): readonly string[] =>
    own === undefined ? [] : own[list];
  const book = limits.spellbook !== null;
  return (
    <>
      {limits.cantrips === 0 ? null : (
        <MultiChoice
          legend="Trucos"
          name="levelup-cantrips"
          hint="Los trucos se lanzan sin gastar espacios de conjuro."
          options={spellOptions(cantrips, profile, [])}
          selected={ids('cantripIds')}
          max={limits.cantrips}
          counter="Trucos elegidos"
          onToggle={select('cantripIds')}
        />
      )}
      {limits.spellbook === null ? null : (
        <MultiChoice
          legend="Libro de conjuros"
          name="levelup-spellbook"
          hint="Los conjuros ya anotados se quedan en el libro; añade los nuevos."
          options={spellOptions(spells, profile, kept).map((option) => ({
            ...option,
            disabled: kept.includes(option.id),
          }))}
          selected={ids('spellbookIds')}
          max={limits.spellbook}
          counter="Conjuros anotados"
          onToggle={select('spellbookIds')}
        />
      )}
      <MultiChoice
        legend="Conjuros preparados"
        name="levelup-prepared"
        hint={book ? 'Elige entre los conjuros de tu libro.' : 'Los conjuros que tienes listos.'}
        options={spellOptions(
          book ? spells.filter(({ id }) => ids('spellbookIds').includes(id)) : spells,
          profile,
          [],
        )}
        selected={ids('preparedIds')}
        max={limits.prepared}
        counter="Conjuros preparados"
        onToggle={select('preparedIds')}
      />
    </>
  );
}
