import { masteryLine } from '../../../application/character/masteryLine';
import { classOf } from '../../../application/character/wizard/catalogue';
import {
  backgroundToolOptions,
  expertiseSelection,
  featureChoices,
  masterySelection,
  pickedOption,
  skillSelection,
  toolSelection,
} from '../../../application/character/wizard/classChoices';
import { nameOfSubject } from '../../../application/character/wizard/names';
import {
  backgroundOf,
  type OriginFeat,
  originFeats,
  proficientSkills,
  skillOfSpecies,
  speciesOf,
} from '../../../application/character/wizard/origin';
import { FEAT_SUBTITLES, nameOf } from '../../../application/compendium/format';
import { byLabel } from '../../../application/compendium/normalize';
import { orList } from '../../../application/shared/lists';
import type { FeatChoiceSpec, Weapon } from '../../../domain/rules/RuleProfile';
import { RichText } from '../compendium/RichText';
import { ChoiceGroup, MultiChoice, Notice, SelectField } from './controls';
import { FEAT_SOURCES, type StepProps } from './stepProps';

function ClassPicks({ profile, draft, dispatch }: StepProps) {
  const klass = classOf(profile, draft.classId);
  const background = backgroundOf(profile, draft.backgroundId);
  if (klass === null) return <Notice>Elige primero una clase para ver sus competencias.</Notice>;
  const skills = skillSelection(klass, profile);
  const expertise = expertiseSelection(klass, proficientSkills(draft, profile));
  const tools = toolSelection(klass, profile);
  const masteries = masterySelection(klass, profile);
  const known = [
    ...(background === null ? [] : background.skillProficiencies),
    ...skillOfSpecies(speciesOf(profile, draft.speciesId), draft),
  ];
  const backgroundTools =
    background === null ? null : backgroundToolOptions(background.toolProficiency, profile);
  return (
    <>
      <MultiChoice
        legend="Habilidades de clase"
        name="skills"
        hint={`Tu clase te deja elegir entre ${orList(skills.offered.map((id) => nameOf(profile.skills, id)))}.`}
        options={byLabel(
          skills.offered.map((id) => ({
            id,
            label: nameOf(profile.skills, id),
            note: known.includes(id) ? 'Ya la tienes' : undefined,
          })),
        )}
        selected={draft.skillIds}
        max={skills.max}
        counter="Habilidades elegidas"
        compact
        onToggle={(id) => dispatch({ type: 'toggle', field: 'skillIds', id })}
      />
      {expertise.max === 0 ? null : (
        <MultiChoice
          legend="Pericia"
          name="expertise"
          hint="Tu bonificador por competencia se duplica en estas habilidades."
          options={byLabel(
            expertise.offered.map((id) => ({ id, label: nameOf(profile.skills, id) })),
          )}
          selected={draft.expertiseSkillIds}
          max={expertise.max}
          counter="Pericias elegidas"
          compact
          onToggle={(id) => dispatch({ type: 'toggle', field: 'expertiseSkillIds', id })}
        />
      )}
      {tools.max === 0 ? null : (
        <MultiChoice
          legend="Herramientas de clase"
          name="tools"
          hint="Elige las herramientas que tu clase te enseña a usar."
          options={byLabel(
            tools.offered.map((id) => ({ id, label: nameOfSubject(profile, id, null) })),
          )}
          selected={draft.toolIds}
          max={tools.max}
          counter="Herramientas elegidas"
          compact
          onToggle={(id) => dispatch({ type: 'toggle', field: 'toolIds', id })}
        />
      )}
      {backgroundTools === null ? null : (
        <SelectField
          id="background-tool"
          label="Herramienta de tu trasfondo"
          hint="Tu trasfondo te enseña a usar una herramienta de esta categoría."
          value={draft.backgroundToolId}
          empty="Elige una herramienta"
          options={byLabel(
            backgroundTools.map((id) => ({ id, label: nameOfSubject(profile, id, null) })),
          )}
          onChange={(itemId) => dispatch({ type: 'set-background-tool', itemId })}
        />
      )}
      {featureChoices(klass, draft, profile).map((view) =>
        view.kind === 'options' ? (
          <ChoiceGroup
            key={`${view.featureId}.${view.choiceId}`}
            legend={featureName(klass, view.featureId)}
            name={`feature-${view.featureId}`}
            value={pickedOption(draft, view.featureId, view.choiceId)}
            options={view.options.map((option) => ({
              id: option.id,
              label: option.name,
              detail: option.description,
            }))}
            onChange={(optionId) =>
              dispatch({
                type: 'pick-feature-option',
                featureId: view.featureId,
                choiceId: view.choiceId,
                optionId,
              })
            }
          />
        ) : (
          <ChoiceGroup
            key={`${view.featureId}.${view.choiceId}`}
            legend={featureName(klass, view.featureId)}
            name={`feature-${view.featureId}`}
            value={pickedOption(draft, view.featureId, view.choiceId)}
            options={byLabel(
              [...view.feats, ...view.alternatives].map((option) => ({
                id: option.id,
                label: option.name,
                detail: option.description,
              })),
            )}
            onChange={(optionId) =>
              dispatch({
                type: 'pick-feature-option',
                featureId: view.featureId,
                choiceId: view.choiceId,
                optionId,
              })
            }
          />
        ),
      )}
      {masteries.max === 0 ? null : (
        <MultiChoice
          legend="Maestría con armas"
          name="masteries"
          hint="Con estas armas puedes usar su propiedad de maestría."
          options={byLabel(
            masteries.offered.map((id) => {
              const weapon = profile.weapons.find((candidate) => candidate.id === id) as Weapon;
              return {
                id,
                label: weapon.name,
                detail: masteryLine(profile, weapon),
              };
            }),
          )}
          selected={draft.masteryIds}
          max={masteries.max}
          counter="Armas elegidas"
          onToggle={(id) => dispatch({ type: 'toggle', field: 'masteryIds', id })}
        />
      )}
    </>
  );
}

const featureName = (klass: NonNullable<ReturnType<typeof classOf>>, featureId: string): string =>
  (klass.features.find(({ id }) => id === featureId) as { name: string }).name;

function OriginFeatPicks({
  feat,
  profile,
  draft,
  dispatch,
}: StepProps & { readonly feat: OriginFeat }) {
  const { spec, source, draft: picks } = feat;
  const background = backgroundOf(profile, draft.backgroundId);
  const name = `${feat.feat.name} ${FEAT_SOURCES[source]}`;
  return (
    <section class="wz-detail" aria-label={`Dote ${name}`}>
      <h3>{name}</h3>
      <p class="wz-hint">{FEAT_SUBTITLES[feat.feat.category]}</p>
      <RichText text={feat.feat.description} />
      {spec === null ? null : spec.kind === 'spells' ? (
        <>
          {source === 'background' &&
          background !== null &&
          background.originFeatOption !== null ? (
            <p>Lista de conjuros: {nameOfSubject(profile, background.originFeatOption, null)}</p>
          ) : (
            <ChoiceGroup
              legend={`Lista de conjuros ${FEAT_SOURCES[source]}`}
              name={`feat-${source}-list`}
              value={picks.listClassId}
              compact
              options={spec.listClassIds.map((id) => ({
                id,
                label: nameOfSubject(profile, id, null),
              }))}
              onChange={(value) =>
                dispatch({ type: 'set-feat-field', source, field: 'listClassId', value })
              }
            />
          )}
          <ChoiceGroup
            legend={`Aptitud mágica ${FEAT_SOURCES[source]}`}
            name={`feat-${source}-ability`}
            value={picks.abilityId}
            compact
            options={spec.abilityIds.map((id) => ({ id, label: nameOf(profile.abilities, id) }))}
            onChange={(value) =>
              dispatch({ type: 'set-feat-field', source, field: 'abilityId', value })
            }
          />
          <Notice>Los conjuros de esta dote se eligen en el paso de conjuros.</Notice>
        </>
      ) : (
        <FeatProficiencies
          feat={feat}
          spec={spec}
          profile={profile}
          draft={draft}
          dispatch={dispatch}
        />
      )}
    </section>
  );
}

function FeatProficiencies({
  feat,
  spec,
  profile,
  draft,
  dispatch,
}: StepProps & {
  readonly feat: OriginFeat;
  readonly spec: Extract<FeatChoiceSpec, { kind: 'proficiencies' }>;
}) {
  const { source, draft: picks } = feat;
  const known: readonly string[] = [
    ...profile.backgrounds
      .filter(({ id }) => id === draft.backgroundId)
      .flatMap(({ skillProficiencies }) => skillProficiencies),
    ...skillOfSpecies(speciesOf(profile, draft.speciesId), draft),
    ...draft.skillIds,
  ];
  const taken = [...picks.skillIds, ...picks.toolIds];
  const full = taken.length >= spec.count;
  const tools = profile.items.filter(({ categories }) =>
    categories.includes(spec.toolCategoryId as string),
  );
  const options = [
    ...byLabel(
      (spec.skills ? profile.skills : []).map((skill) => ({
        field: 'skillIds' as const,
        id: skill.id,
        label: skill.name,
        held: known.includes(skill.id),
      })),
    ),
    ...byLabel(
      tools.map((tool) => ({
        field: 'toolIds' as const,
        id: tool.id,
        label: tool.name,
        held: false,
      })),
    ),
  ];
  return (
    <fieldset class="wz-group" aria-describedby={`feat-${source}-picks-hint`}>
      <legend>Competencias {FEAT_SOURCES[source]}</legend>
      <p id={`feat-${source}-picks-hint`} class="wz-hint">
        Elige {spec.count} entre habilidades y herramientas.
      </p>
      <p class="wz-count">
        Competencias elegidas: {taken.length} de {spec.count}
      </p>
      <div class="wz-options wz-options-compact">
        {options.map((option) => {
          const checked = picks[option.field].includes(option.id);
          return (
            <label key={`${option.field}-${option.id}`} class="wz-option">
              <input
                type="checkbox"
                checked={checked}
                disabled={full && !checked}
                onChange={() =>
                  dispatch({ type: 'toggle-feat-pick', source, field: option.field, id: option.id })
                }
              />
              <span class="wz-option-body">
                <span class="wz-option-label">{option.label}</span>
                {option.held ? <span class="wz-option-note">Ya la tienes</span> : null}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export function ProficienciesStep(props: StepProps) {
  return (
    <>
      <ClassPicks {...props} />
      {originFeats(props.draft, props.profile).map((feat) => (
        <OriginFeatPicks key={feat.source} {...props} feat={feat} />
      ))}
    </>
  );
}
