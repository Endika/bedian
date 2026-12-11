import {
  PERSONALITY_FIELDS,
  PERSONALITY_PRIVACY,
} from '../../../application/character/personality';
import {
  MAX_NAME_LENGTH,
  MAX_PERSONALITY_LENGTH,
} from '../../../application/character/wizard/validate';
import { Field } from '../../auth/Field';
import { TextAreaField } from './controls';
import { GenderChoice } from './GenderChoice';
import type { StepProps } from './stepProps';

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
        <p class="wz-privacy">{PERSONALITY_PRIVACY}</p>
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
