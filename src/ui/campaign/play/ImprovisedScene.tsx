import { useId, useState } from 'preact/hooks';
import type { MapSummary } from '../../../application/board/MapRepository';
import { IMPROVISED_NAME_MESSAGE } from '../../../application/campaign/play/playMessages';

/** What the person chose for the map of the scene: none yet, a new blank one, or one of the library. */
export type ImprovisedMap =
  | { kind: 'none' }
  | { kind: 'basic' }
  | { kind: 'library'; mapId: string };

type Props = {
  maps: readonly MapSummary[];
  busy: boolean;
  onMake(name: string, map: ImprovisedMap): Promise<boolean>;
};

const NONE = 'none';
const BASIC = 'basic';

const choiceOf = (value: string): ImprovisedMap =>
  value === NONE
    ? { kind: 'none' }
    : value === BASIC
      ? { kind: 'basic' }
      : { kind: 'library', mapId: value };

/** A scene that is not in the dossier, such as a particular battle: a name and a map, and it is on the table. */
export function ImprovisedScene({ maps, busy, onMake }: Props) {
  const nameId = useId();
  const mapId = useId();
  const [name, setName] = useState('');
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
    if (await onMake(name.trim(), choiceOf(choice))) setName('');
  };

  return (
    <details class="play-improvised">
      <summary>Escena improvisada</summary>
      <form class="play-improvised-form" onSubmit={submit} noValidate>
        <div class="field">
          <label for={nameId}>Nombre de la escena</label>
          <input
            id={nameId}
            type="text"
            maxLength={80}
            value={name}
            aria-invalid={problem ? 'true' : undefined}
            onInput={(event) => setName(event.currentTarget.value)}
          />
          {problem ? <p class="field-error">{problem}</p> : null}
        </div>
        <div class="field">
          <label for={mapId}>Mapa</label>
          <select
            id={mapId}
            value={choice}
            onChange={(event) => setChoice(event.currentTarget.value)}
          >
            <option value={BASIC}>Mapa básico en blanco</option>
            <option value={NONE}>Sin mapa todavía</option>
            {maps.map((map) => (
              <option key={map.id} value={map.id}>
                {map.name}
              </option>
            ))}
          </select>
        </div>
        <button class="button" type="submit" disabled={busy}>
          Crear escena
        </button>
      </form>
    </details>
  );
}
