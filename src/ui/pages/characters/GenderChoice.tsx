import { classOf } from '../../../application/character/wizard/catalogue';
import { genderedName } from '../../../application/character/wizard/names';
import { required } from '../../../application/compendium/required';
import type { GrammaticalGender } from '../../../domain/character/Character';
import { ChoiceGroup } from './controls';
import type { StepProps } from './stepProps';

const FORMS: readonly { id: GrammaticalGender; label: string; pronoun: string }[] = [
  { id: 'feminine', label: 'Femenino', pronoun: 'ella' },
  { id: 'masculine', label: 'Masculino', pronoun: 'él' },
  { id: 'neutral', label: 'No binario u otro', pronoun: 'elle' },
];

/** How the texts talk about the character; it changes words and nothing in the rules. */
export function GenderChoice({ profile, draft, dispatch }: StepProps) {
  const example = classOf(profile, draft.classId) ?? required(profile.classes, 0);
  return (
    <ChoiceGroup
      legend="¿Cómo hablamos de tu personaje?"
      name="gender"
      hint="Solo cambia las palabras: el nombre de la clase y cómo te narra el máster («la guerrera», «el guerrero», «le guerrere»). No cambia ninguna regla ni cifra, y puedes cambiarlo cuando quieras."
      value={draft.gender}
      compact
      options={FORMS.map(({ id, label, pronoun }) => ({
        id,
        label,
        detail: `${genderedName(example.name, id)}, ${pronoun}`,
      }))}
      onChange={(id) => dispatch({ type: 'set-gender', gender: id as GrammaticalGender })}
    />
  );
}
