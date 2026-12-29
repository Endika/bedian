import { classOf, featOf } from '../../../application/character/wizard/catalogue';
import {
  languageFits,
  languageSelection,
} from '../../../application/character/wizard/classChoices';
import { genderedName } from '../../../application/character/wizard/names';
import {
  backgroundOf,
  SPECIES_SPELL_ABILITIES,
  speciesChoiceValue,
  speciesGivesSpells,
  speciesOf,
} from '../../../application/character/wizard/origin';
import { formatMetres, joinNames, nameOf } from '../../../application/compendium/format';
import { byLabel } from '../../../application/compendium/normalize';
import { andList, orList } from '../../../application/shared/lists';
import type { Species, SpeciesChoice } from '../../../domain/rules/RuleProfile';
import { Facts } from '../compendium/parts';
import { NamedText } from '../compendium/RichText';
import { ChoiceGroup, MultiChoice, SelectField } from './controls';
import type { StepProps } from './stepProps';

function SpeciesChoiceControl({
  choice,
  profile,
  draft,
  dispatch,
}: StepProps & { readonly choice: SpeciesChoice }) {
  const known: readonly string[] = profile.backgrounds
    .filter(({ id }) => id === draft.backgroundId)
    .flatMap(({ skillProficiencies }) => skillProficiencies);
  const value = speciesChoiceValue(draft, choice.id);
  const pick = (optionId: string) =>
    dispatch({ type: 'set-species-choice', choiceId: choice.id, optionId });
  switch (choice.kind) {
    case 'lineage':
      return (
        <ChoiceGroup
          legend={choice.name}
          name={`species-${choice.id}`}
          value={value}
          options={choice.options.map((option) => ({
            id: option.id,
            label: option.name,
            detail: option.description,
          }))}
          onChange={pick}
        />
      );
    case 'skill':
      return (
        <SelectField
          id={`species-${choice.id}`}
          label={`${choice.name}: habilidad`}
          value={value}
          empty="Elige una habilidad"
          required
          options={byLabel(
            choice.skillIds.map((id) => ({
              id,
              label: `${nameOf(profile.skills, id)}${known.includes(id) ? ' (ya la tienes)' : ''}`,
            })),
          )}
          onChange={(id) => id !== null && pick(id)}
        />
      );
    case 'feat':
      return (
        <SelectField
          id={`species-${choice.id}`}
          label={`${choice.name}: dote de origen`}
          value={value}
          empty="Elige una dote"
          required
          options={byLabel(
            profile.feats
              .filter(({ category }) => category === choice.category)
              .map(({ id, name }) => ({ id, label: name })),
          )}
          onChange={(id) => id !== null && pick(id)}
        />
      );
  }
}

function SpeciesSummary({
  species,
  profile,
  gender,
}: {
  species: Species;
  profile: StepProps['profile'];
  gender: StepProps['draft']['gender'];
}) {
  return (
    <section class="wz-detail" aria-label="Resumen de la especie">
      <h3>{genderedName(species.forms, gender)}</h3>
      <Facts
        facts={[
          ['Velocidad', formatMetres(species.speed)],
          ['Tamaño', joinNames(profile.creatureSizes, species.sizes, orList)],
        ]}
      />
      <details class="wz-more">
        <summary>Rasgos de la especie</summary>
        {species.traits.map((trait) => (
          <NamedText key={trait.id} name={trait.name} text={trait.description} />
        ))}
      </details>
    </section>
  );
}

export function OriginStep(props: StepProps) {
  const { profile, draft, dispatch } = props;
  const background = backgroundOf(profile, draft.backgroundId);
  const species = speciesOf(profile, draft.speciesId);
  const languages = languageSelection(classOf(profile, draft.classId), profile);
  return (
    <>
      <ChoiceGroup
        legend="Trasfondo"
        name="background"
        hint="Tu trasfondo cuenta lo que hacías antes de aventurarte: da competencias, una dote de origen y mejora tus características."
        value={draft.backgroundId}
        options={byLabel(
          profile.backgrounds.map((candidate) => ({
            id: candidate.id,
            label: genderedName(candidate.forms, draft.gender),
            detail: `${joinNames(profile.skills, candidate.skillProficiencies, andList)} · ${featOf(profile, candidate.originFeat).name}`,
          })),
        )}
        onChange={(backgroundId) => dispatch({ type: 'select-background', backgroundId })}
      />
      {background === null ? null : (
        <section class="wz-detail" aria-label="Resumen del trasfondo">
          <h3>{genderedName(background.forms, draft.gender)}</h3>
          <Facts
            facts={[
              [
                'Mejora características',
                andList(background.abilityOptions.map((id) => nameOf(profile.abilities, id))),
              ],
              ['Habilidades', joinNames(profile.skills, background.skillProficiencies, andList)],
              ['Dote de origen', featOf(profile, background.originFeat).name],
            ]}
          />
        </section>
      )}
      <ChoiceGroup
        legend="Especie"
        name="species"
        hint="Tu especie es tu linaje: da velocidad, sentidos y rasgos propios."
        value={draft.speciesId}
        options={byLabel(
          profile.species.map((candidate) => ({
            id: candidate.id,
            label: genderedName(candidate.forms, draft.gender),
            detail: `${formatMetres(candidate.speed)} · ${joinNames(profile.creatureSizes, candidate.sizes, orList)}`,
          })),
        )}
        onChange={(speciesId) => dispatch({ type: 'select-species', speciesId })}
      />
      {species === null ? null : (
        <>
          <SpeciesSummary species={species} profile={profile} gender={draft.gender} />
          {species.choices.map((choice) => (
            <SpeciesChoiceControl key={choice.id} {...props} choice={choice} />
          ))}
          {speciesGivesSpells(species, draft.speciesChoices) ? (
            <ChoiceGroup
              legend="Aptitud mágica de tu especie"
              name="species-ability"
              hint={`Los conjuros que te da tu especie se lanzan con ${orList(
                SPECIES_SPELL_ABILITIES.map((id) => nameOf(profile.abilities, id)),
              )}.`}
              value={draft.speciesAbility}
              compact
              options={SPECIES_SPELL_ABILITIES.map((id) => ({
                id,
                label: nameOf(profile.abilities, id),
              }))}
              onChange={(id) =>
                dispatch({
                  type: 'set-species-ability',
                  abilityId: id as (typeof SPECIES_SPELL_ABILITIES)[number],
                })
              }
            />
          ) : null}
        </>
      )}
      <SelectField
        id="alignment"
        label="Alineamiento (opcional)"
        hint="Describe cómo se comporta tu personaje; no cambia ninguna regla."
        value={draft.alignmentId}
        empty="Sin alineamiento"
        options={profile.alignments.map(({ id, name }) => ({ id, label: name }))}
        onChange={(alignmentId) => dispatch({ type: 'set-alignment', alignmentId })}
      />
      <MultiChoice
        legend="Idiomas"
        name="languages"
        hint={`Ya conoces ${andList(languages.known.map((id) => nameOf(profile.languages, id)))}. Elige ${languages.max} más.${
          languages.outsideTable > 0 ? ` De los raros, como mucho ${languages.outsideTable}.` : ''
        }`}
        options={byLabel(
          [...new Set([...languages.offered, ...draft.languageIds])].map((id) => {
            const open =
              draft.languageIds.includes(id) || languageFits(languages, draft.languageIds, id);
            const rare = open ? 'Raro' : 'Raro: ya has elegido los que puedes';
            return {
              id,
              label: nameOf(profile.languages, id),
              detail: languages.table.includes(id) ? undefined : rare,
              disabled: !open,
            };
          }),
        )}
        selected={draft.languageIds}
        max={languages.max}
        counter="Idiomas elegidos"
        compact
        onToggle={(id) => dispatch({ type: 'toggle', field: 'languageIds', id })}
      />
    </>
  );
}
