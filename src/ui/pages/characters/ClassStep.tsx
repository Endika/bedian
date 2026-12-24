import { classOf } from '../../../application/character/wizard/catalogue';
import { genderedName } from '../../../application/character/wizard/names';
import { abilityAbbreviation, primaryAbilitiesText } from '../../../application/compendium/format';
import { byLabel } from '../../../application/compendium/normalize';
import { andList } from '../../../application/shared/lists';
import { Facts } from '../compendium/parts';
import { RichText } from '../compendium/RichText';
import { ChoiceGroup } from './controls';
import { GenderChoice } from './GenderChoice';
import type { StepProps } from './stepProps';

export function ClassStep(props: StepProps) {
  const { profile, draft, dispatch } = props;
  const klass = classOf(profile, draft.classId);
  return (
    <>
      <GenderChoice {...props} />
      <ChoiceGroup
        legend="Clase"
        name="class"
        hint="Tu clase es lo que sabes hacer: cómo luchas, qué conjuros lanzas, qué aportas al grupo."
        value={draft.classId}
        options={byLabel(
          profile.classes.map((candidate) => ({
            id: candidate.id,
            label: genderedName(candidate.name, draft.gender),
            detail: `Dado de golpe d${candidate.hitDie} · ${primaryAbilitiesText(candidate, profile.abilities)}`,
          })),
        )}
        onChange={(classId) => dispatch({ type: 'select-class', classId })}
      />
      {klass === null ? null : (
        <section class="wz-detail" aria-label="Resumen de la clase">
          <h3>{genderedName(klass.name, draft.gender)}</h3>
          <Facts
            facts={[
              ['Dado de golpe', `d${klass.hitDie}`],
              ['Característica principal', primaryAbilitiesText(klass, profile.abilities)],
              [
                'Salvaciones',
                andList(klass.savingThrows.map((id) => abilityAbbreviation(profile.abilities, id))),
              ],
              ['Conjuros', klass.spellcasting === null ? 'No lanza conjuros' : 'Lanza conjuros'],
            ]}
          />
          <details class="wz-more">
            <summary>Rasgos de nivel 1</summary>
            {klass.features
              .filter(({ level }) => level === 1)
              .map((feature) => (
                <div key={feature.id}>
                  <h4>{feature.name}</h4>
                  <RichText text={feature.description} />
                </div>
              ))}
          </details>
        </section>
      )}
    </>
  );
}
