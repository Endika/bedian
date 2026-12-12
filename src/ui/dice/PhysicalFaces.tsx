import type { FaceSlot } from '../../application/dice/physicalFaces';

type PhysicalFacesProps = {
  slots: readonly FaceSlot[];
  typed: readonly string[];
  /** What is wrong with each face, once the person has tried to roll. */
  problems: readonly (string | null)[];
  onInput(index: number, value: string): void;
};

export const faceInputId = (index: number) => `dice-face-${index}`;

/** One box for each die of the notation, where the person types what the real die showed. */
export function PhysicalFaces({ slots, typed, problems, onInput }: PhysicalFacesProps) {
  return (
    <fieldset class="dice-faces">
      <legend>¿Qué ha salido en cada dado?</legend>
      {slots.map((slot, index) => {
        const id = faceInputId(index);
        const problem = problems[index];
        return (
          <div class="field dice-face" key={id}>
            <label for={id}>{slot.label}</label>
            <input
              id={id}
              type="text"
              inputmode="numeric"
              autocomplete="off"
              maxLength={4}
              value={typed[index] ?? ''}
              aria-invalid={problem ? 'true' : undefined}
              aria-describedby={problem ? `${id}-error` : undefined}
              onInput={(event) => onInput(index, event.currentTarget.value)}
            />
            {problem ? (
              <p id={`${id}-error`} class="field-error">
                {problem}
              </p>
            ) : null}
          </div>
        );
      })}
    </fieldset>
  );
}
