import { PERSONALITY_PRIVACY } from '../../../../application/character/personality';
import { withNotes, withPersonality } from '../../../../application/character/sheet/edits';
import {
  MAX_NOTES_LENGTH,
  MAX_PERSONALITY_LENGTH,
} from '../../../../application/character/wizard/validate';
import { TextAreaField } from '../controls';
import type { BlockProps } from './blocks';

export function Personality({ model, change }: BlockProps) {
  return (
    <section class="sheet-block" aria-labelledby="sheet-personality">
      <h2 id="sheet-personality">Personalidad y notas</h2>
      <p class="wz-privacy no-print">{PERSONALITY_PRIVACY}</p>
      {model.personality.map(({ field, label, hint, text }) => (
        <div key={field}>
          <div class="no-print">
            <TextAreaField
              id={`personality-${field}`}
              label={label}
              hint={hint}
              value={text}
              maxLength={MAX_PERSONALITY_LENGTH}
              onInput={(value) => change((found) => withPersonality(found, field, value))}
            />
          </div>
          {text === '' ? null : (
            <div class="print-only">
              <h3>{label}</h3>
              <p>{text}</p>
            </div>
          )}
        </div>
      ))}
      <div class="no-print">
        <TextAreaField
          id="character-notes"
          label="Notas"
          hint="Tus apuntes: pistas, deudas, nombres que no quieres olvidar."
          value={model.notes}
          maxLength={MAX_NOTES_LENGTH}
          onInput={(value) => change((found) => withNotes(found, value))}
        />
      </div>
      {model.notes === '' ? null : (
        <div class="print-only">
          <h3>Notas</h3>
          <p>{model.notes}</p>
        </div>
      )}
    </section>
  );
}
