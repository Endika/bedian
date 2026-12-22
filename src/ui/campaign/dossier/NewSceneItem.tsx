import { useEffect, useState } from 'preact/hooks';
import type { Bounds } from '../../../domain/campaign/dossier/parseDossier';

type Props = {
  /** What every id of the form starts with. */
  idKey: string;
  /** What is made, as «lugar». */
  noun: string;
  name: Pick<Bounds, 'max'>;
  detail: Pick<Bounds, 'max' | 'line'> & { label: string };
  onCreate(name: string, detail: string): void;
  onCancel(): void;
};

/** The short form that makes something of the dossier without leaving the scene: its name and one more text. */
export function NewSceneItem({ idKey, noun, name: nameBounds, detail, onCreate, onCancel }: Props) {
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [blank, setBlank] = useState(false);
  const nameId = `${idKey}-name`;
  const detailId = `${idKey}-detail`;
  useEffect(() => document.getElementById(nameId)?.focus(), [nameId]);
  const create = () => {
    if (name.trim() === '') {
      setBlank(true);
      document.getElementById(nameId)?.focus();
      return;
    }
    onCreate(name.trim(), text.trim());
  };
  const createOnEnter = (event: KeyboardEvent) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    create();
  };
  const detailProps = {
    id: detailId,
    maxLength: detail.max,
    value: text,
    onInput: (event: { currentTarget: HTMLInputElement | HTMLTextAreaElement }) =>
      setText(event.currentTarget.value),
  };
  return (
    <fieldset class="dossier-new-place">
      <legend class="visually-hidden">{`${noun.charAt(0).toUpperCase()}${noun.slice(1)} nuevo`}</legend>
      <div class="field">
        <label for={nameId}>Nombre del {noun} nuevo</label>
        <input
          id={nameId}
          type="text"
          maxLength={nameBounds.max}
          autocomplete="off"
          aria-required="true"
          aria-invalid={blank ? 'true' : undefined}
          aria-describedby={blank ? `${nameId}-error` : undefined}
          value={name}
          onInput={(event) => {
            setName(event.currentTarget.value);
            setBlank(false);
          }}
          onKeyDown={createOnEnter}
        />
        {blank ? (
          <p id={`${nameId}-error`} class="field-error">
            Ponle un nombre al {noun} para crearlo.
          </p>
        ) : null}
      </div>
      <div class="field">
        <label for={detailId}>
          {detail.label} del {noun} nuevo
        </label>
        {detail.line ? (
          <input type="text" autocomplete="off" {...detailProps} onKeyDown={createOnEnter} />
        ) : (
          <textarea rows={2} {...detailProps} />
        )}
      </div>
      <div class="dossier-actions">
        <button type="button" class="button" onClick={create}>
          Crear y añadir a la escena
        </button>
        <button type="button" class="button button-quiet" onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </fieldset>
  );
}
