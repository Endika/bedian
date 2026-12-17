import { useId, useState } from 'preact/hooks';
import type { MapSummary } from '../../../application/board/MapRepository';
import { IMPROVISED_NAME_MESSAGE } from '../../../application/campaign/play/playMessages';

/** What the person chose for the map of the scene: a new blank one, or one of the library. */
export type ImprovisedMap = { kind: 'basic' } | { kind: 'library'; mapId: string };

type Props = {
  maps: readonly MapSummary[];
  /** What the scene is called unless the person writes another name. */
  defaultName: string;
  busy: boolean;
  onMake(name: string, map: ImprovisedMap): Promise<boolean>;
};

const BASIC = 'basic';

const choiceOf = (value: string): ImprovisedMap =>
  value === BASIC ? { kind: 'basic' } : { kind: 'library', mapId: value };

/** A scene that is not in the dossier, such as a particular battle: a name and a map, and it becomes a board of the campaign. */
export function ImprovisedScene({ maps, defaultName, busy, onMake }: Props) {
  const nameId = 'play-improvised-name';
  const mapId = useId();
  const problemId = useId();
  const noteId = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const name = typed ?? defaultName;
  const [choice, setChoice] = useState(BASIC);
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async (event: Event) => {
    event.preventDefault();
    if (busy) return;
    if (name.trim() === '') {
      setProblem(IMPROVISED_NAME_MESSAGE);
      document.getElementById(nameId)?.focus();
      return;
    }
    setProblem(null);
    if (await onMake(name.trim(), choiceOf(choice))) setTyped(null);
  };

  return (
    <details class="play-improvised">
      <summary>Improvisar una escena</summary>
      <form class="play-improvised-form" onSubmit={submit} noValidate>
        <div class="field">
          <label for={nameId}>Nombre de la escena</label>
          <input
            id={nameId}
            type="text"
            maxLength={80}
            value={name}
            aria-invalid={problem ? 'true' : undefined}
            aria-describedby={problem ? `${noteId} ${problemId}` : noteId}
            onInput={(event) => setTyped(event.currentTarget.value)}
          />
          <p id={noteId} class="form-note">
            Los jugadores verán este nombre.
          </p>
          {problem ? (
            <p id={problemId} class="field-error">
              {problem}
            </p>
          ) : null}
        </div>
        <div class="field">
          <label for={mapId}>Mapa</label>
          <select
            id={mapId}
            value={choice}
            onChange={(event) => setChoice(event.currentTarget.value)}
          >
            <option value={BASIC}>Mapa básico en blanco</option>
            {maps.map((map) => (
              <option key={map.id} value={map.id}>
                {map.name}
              </option>
            ))}
          </select>
        </div>
        <button class="button" type="submit" disabled={busy}>
          Preparar escena
        </button>
      </form>
    </details>
  );
}
