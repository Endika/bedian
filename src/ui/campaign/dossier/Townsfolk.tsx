import { useState } from 'preact/hooks';
import {
  MAX_PROFILE_LENGTH,
  MAX_ROLE_LENGTH,
  MAX_TOWN_LINES,
  MAX_TOWNSFOLK,
  type Town,
  type Townsperson,
} from '../../../domain/ambient/Town';
import { MAX_LABEL_LENGTH } from '../../../domain/board/GridMap';
import type { DossierPlace } from '../../../domain/campaign/dossier/Dossier';
import { useServices } from '../../services/ServicesProvider';
import { SECRET_MARK } from './sections';
import { useTown } from './useTown';

const DEFAULT_COUNT = 8;

const calledOf = ({ name }: Townsperson): string => name.trim() || 'alguien sin nombre';

function PersonFields({
  person,
  onEdit,
}: {
  person: Townsperson;
  onEdit(fields: Partial<Townsperson>): void;
}) {
  const { illustrations } = useServices();
  return (
    <div class="town-fields">
      <label class="field">
        Nombre
        <input
          value={person.name}
          maxLength={MAX_LABEL_LENGTH}
          autocomplete="off"
          onInput={(event) => onEdit({ name: event.currentTarget.value })}
        />
      </label>
      <label class="field">
        A qué se dedica
        <input
          value={person.role}
          maxLength={MAX_ROLE_LENGTH}
          autocomplete="off"
          onInput={(event) => onEdit({ role: event.currentTarget.value })}
        />
      </label>
      <label class="field">
        Retrato
        <select
          value={person.portrait ?? ''}
          onChange={(event) => onEdit({ portrait: event.currentTarget.value || null })}
        >
          <option value="">Sin retrato</option>
          {illustrations.people.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label class="field">
        Cómo se mueve
        <select
          value={person.moves}
          onChange={(event) =>
            onEdit({ moves: event.currentTarget.value === 'stay' ? 'stay' : 'stroll' })
          }
        >
          <option value="stay">Se queda en su sitio</option>
          <option value="stroll">Pasea por los alrededores</option>
        </select>
      </label>
      <label class="field town-wide">
        <span>
          Cómo es y qué quiere <span class="dossier-secret">{SECRET_MARK}</span>
        </span>
        <textarea
          rows={3}
          value={person.profile}
          maxLength={MAX_PROFILE_LENGTH}
          onInput={(event) => onEdit({ profile: event.currentTarget.value })}
        />
      </label>
      <label class="field town-wide">
        Lo que dice al pasar, una frase por línea (hasta {MAX_TOWN_LINES})
        <textarea
          rows={3}
          value={person.lines.join('\n')}
          onInput={(event) => onEdit({ lines: event.currentTarget.value.split('\n') })}
        />
      </label>
    </div>
  );
}

function Talks({ town, onRemove }: { town: Town; onRemove(index: number): void }) {
  if (town.talks.length === 0) return null;
  const nameOf = (id: string) => calledOf(town.people.find((person) => person.id === id)!);
  return (
    <>
      <h4>De qué hablan entre sí</h4>
      <ul class="town-list">
        {town.talks.map((talk, index) => (
          <li key={JSON.stringify(talk)} class="town-talk">
            <div>
              {talk.map(({ who, text }) => (
                <p key={`${who}:${text}`}>
                  <strong>{nameOf(who)}:</strong> {text}
                </p>
              ))}
            </div>
            <button
              type="button"
              class="button button-quiet"
              aria-label={`Quitar la charla ${index + 1}`}
              onClick={() => onRemove(index)}
            >
              Quitar
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function TownEditor({ campaignId, place, cast }: Omit<Props, 'name'>) {
  const { illustrations } = useServices();
  const { town, dirty, busy, notice, ...act } = useTown(campaignId, place, cast);
  const [open, setOpen] = useState<string | null>(null);
  const [count, setCount] = useState(DEFAULT_COUNT);
  return (
    <>
      <p class="form-note">
        La gente corriente del lugar: pasea, charla entre sí en bocadillos y el máster le da voz
        cuando el grupo le habla. Aparece al crearse el tablero del lugar.
      </p>
      {town === null && notice === null ? <p class="form-note">Buscando a los vecinos…</p> : null}
      {town ? (
        <fieldset class="town-body" disabled={busy} aria-busy={busy}>
          <legend class="visually-hidden">Vecinos de {place.name || 'este lugar'}</legend>
          <ul class="town-list">
            {town.people.map((person) => {
              const face = person.portrait && illustrations.portrait(person.portrait);
              return (
                <li key={person.id}>
                  <div class="town-person">
                    {face ? <img src={face} alt="" width={40} height={40} /> : null}
                    <p class="town-name">
                      <strong>{person.name.trim() || 'Sin nombre'}</strong>
                      {person.role ? ` · ${person.role}` : ''}
                    </p>
                    <button
                      type="button"
                      class="button button-quiet"
                      aria-expanded={open === person.id}
                      aria-label={`Editar a ${calledOf(person)}`}
                      onClick={() => setOpen(open === person.id ? null : person.id)}
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      class="button button-quiet"
                      aria-label={`Quitar a ${calledOf(person)}`}
                      onClick={() => act.remove(town, person.id)}
                    >
                      Quitar
                    </button>
                  </div>
                  {open === person.id ? (
                    <PersonFields
                      person={person}
                      onEdit={(fields) => act.edit(town, person.id, fields)}
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
          <Talks town={town} onRemove={(index) => act.removeTalk(town, index)} />
          <div class="dossier-actions">
            {town.people.length < MAX_TOWNSFOLK ? (
              <button
                type="button"
                class="button button-quiet"
                onClick={() => setOpen(act.add(town))}
              >
                Añadir a alguien
              </button>
            ) : null}
            <button type="button" class="button" disabled={!dirty} onClick={() => act.save(town)}>
              Guardar vecinos
            </button>
          </div>
          <div class="dossier-actions town-populate">
            <label class="field town-count">
              Cuántos en total
              <select
                value={count}
                onChange={(event) => setCount(Number(event.currentTarget.value))}
              >
                {Array.from({ length: MAX_TOWNSFOLK }, (_, index) => (
                  <option key={index} value={index + 1}>
                    {index + 1}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              class="button button-quiet"
              onClick={() => act.populate(town, count)}
            >
              {town.people.length === 0 ? 'Poblar este lugar' : 'Completar y escribir sus charlas'}
            </button>
          </div>
        </fieldset>
      ) : null}
      {notice ? (
        <p
          class={notice.kind === 'failed' ? 'form-error' : 'form-note'}
          role={notice.kind === 'failed' ? 'alert' : 'status'}
        >
          {notice.text}
        </p>
      ) : null}
    </>
  );
}

type Props = {
  campaignId: string;
  place: DossierPlace;
  /** The names of the people of the story, for the AI to give nobody else the same. */
  cast: readonly string[];
  /** How the place is named in the labels, such as "Lugar 1: El pozo". */
  name: string;
};

/** The ordinary people of a place, read from the server only once they are asked for. */
export function Townsfolk({ campaignId, place, cast, name }: Props) {
  const [shown, setShown] = useState(false);
  return (
    <div class="dossier-map town">
      <button
        type="button"
        class="button button-quiet"
        aria-expanded={shown}
        aria-label={`Vecinos de ${name}`}
        onClick={() => setShown(!shown)}
      >
        Vecinos
      </button>
      {shown ? <TownEditor campaignId={campaignId} place={place} cast={cast} /> : null}
    </div>
  );
}
