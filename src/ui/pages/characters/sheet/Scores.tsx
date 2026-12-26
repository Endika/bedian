import type { SkillProficiency } from '../../../../domain/character/DerivedStats';
import type { BlockProps } from './blocks';

export const MARKS: Readonly<Record<SkillProficiency, { mark: string; text: string | null }>> = {
  none: { mark: '', text: null },
  half: { mark: '½', text: 'con la mitad de la competencia' },
  proficient: { mark: '●', text: 'con competencia' },
  expertise: { mark: '◆', text: 'con pericia' },
};

export function Abilities({ model }: BlockProps) {
  return (
    <section class="sheet-block" aria-labelledby="sheet-abilities">
      <h2 id="sheet-abilities">Características</h2>
      <ul class="sheet-abilities">
        {model.abilities.map((ability) => (
          <li key={ability.id}>
            <span class="sheet-ability-name">{ability.name}</span>
            <strong class="sheet-big">{ability.score}</strong>
            <span class="sheet-modifier">
              <span class="visually-hidden">Modificador </span>
              {ability.modifier}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Saves({ model }: BlockProps) {
  return (
    <section class="sheet-block" aria-labelledby="sheet-saves">
      <h2 id="sheet-saves">Salvaciones</h2>
      <ul class="sheet-rows">
        {model.savingThrows.map((save) => (
          <li key={save.id}>
            <span class="sheet-mark" aria-hidden="true">
              {save.proficient ? '●' : ''}
            </span>
            <span class="sheet-row-name">
              {save.name}
              {save.proficient ? <span class="visually-hidden"> (con competencia)</span> : null}
            </span>
            <strong>{save.bonus}</strong>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Skills({ model }: BlockProps) {
  return (
    <section class="sheet-block" aria-labelledby="sheet-skills">
      <h2 id="sheet-skills">Habilidades</h2>
      <ul class="sheet-rows sheet-skills">
        {model.skills.map((skill) => {
          const { mark, text } = MARKS[skill.proficiency];
          return (
            <li key={skill.id}>
              <span class="sheet-mark" aria-hidden="true">
                {mark}
              </span>
              <span class="sheet-row-name">
                {skill.name} <small>({skill.ability})</small>
                {text === null ? null : <span class="visually-hidden"> ({text})</span>}
              </span>
              <strong>{skill.bonus}</strong>
            </li>
          );
        })}
      </ul>
      <p class="sheet-passive">
        Percepción pasiva <strong>{model.combat.passivePerception}</strong>
      </p>
    </section>
  );
}
