import type { PersonalityDraft } from '../../../application/character/wizard/draft';
import {
  MAX_NAME_LENGTH,
  MAX_PERSONALITY_LENGTH,
} from '../../../application/character/wizard/validate';
import { Field } from '../../auth/Field';
import { TextAreaField } from './controls';
import { GenderChoice } from './GenderChoice';
import type { StepProps } from './stepProps';

const PERSONALITY_FIELDS: readonly {
  field: keyof PersonalityDraft;
  label: string;
  hint: string;
}[] = [
  {
    field: 'traits',
    label: 'Rasgos de personalidad',
    hint: 'Cómo habla, cómo actúa, qué detalle la hace inconfundible.',
  },
  { field: 'ideals', label: 'Ideales', hint: 'Lo que cree y por lo que lucharía.' },
  { field: 'bonds', label: 'Vínculos', hint: 'Personas, lugares o promesas que le importan.' },
  { field: 'flaws', label: 'Defectos', hint: 'Lo que le mete en líos.' },
  {
    field: 'relationships',
    label: 'Relaciones y personalidad',
    hint: 'Lo que quieras contar: familia, amistades, a quién admira o teme.',
  },
];

export function IdentityStep(props: StepProps) {
  const { draft, dispatch } = props;
  return (
    <>
      <Field
        id="character-name"
        label="Nombre del personaje"
        type="text"
        value={draft.name}
        autocomplete="off"
        error={undefined}
        maxLength={MAX_NAME_LENGTH}
        onInput={(name) => dispatch({ type: 'set-name', name })}
      />
      <GenderChoice {...props} />
      <section class="wz-detail" aria-labelledby="personality-heading">
        <h3 id="personality-heading">Personalidad (opcional)</h3>
        <p class="wz-privacy">
          Todo esto es opcional y privado: se guarda con tu personaje, solo lo ves tú y se usa
          únicamente para que el máster IA dé color a tus partidas. Escribe ficción, nunca datos de
          personas reales.
        </p>
        {PERSONALITY_FIELDS.map(({ field, label, hint }) => (
          <TextAreaField
            key={field}
            id={`personality-${field}`}
            label={label}
            hint={hint}
            value={draft.personality[field]}
            maxLength={MAX_PERSONALITY_LENGTH}
            onInput={(text) => dispatch({ type: 'set-personality', field, text })}
          />
        ))}
      </section>
    </>
  );
}
