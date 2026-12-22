import { useState } from 'preact/hooks';
import { faceKey, stockAddress } from '../../application/assets/portraitFace';
import {
  COVER_GROUPS,
  type CoverGroup,
  coverGroupOf,
  coverOptions,
} from '../../application/board/table/coverPortraits';
import type { TypedCover } from '../../application/board/table/tokenMenu';
import type { TokenCover } from '../../domain/board/BoardToken';
import { MAX_LABEL_LENGTH } from '../../domain/board/GridMap';
import { useLoad } from '../pages/compendium/useLoad';
import { useServices } from '../services/ServicesProvider';

type Props = {
  /** The name of the token, for those who cannot see which one is being disguised. */
  label: string;
  /** The disguise it wears already, to start from it. */
  cover: TokenCover | null;
  onDisguise(typed: TypedCover): void;
  onBack(): void;
};

const pictureOf = (portrait: string): string =>
  stockAddress(faceKey({ defaultPortrait: portrait }) as string) as string;

/** Asks what the group will see of a token: a name and a picture of the gallery, or only the first letter of the name. */
export function DisguiseForm({ label, cover, onDisguise, onBack }: Props) {
  const { compendium } = useServices();
  const { state, retry } = useLoad(async () => (await compendium.monsters()).entries, [compendium]);
  const [name, setName] = useState(cover?.label ?? '');
  const [portrait, setPortrait] = useState(cover?.portrait ?? null);
  const [called, setCalled] = useState('');
  const [group, setGroup] = useState<CoverGroup>(() => coverGroupOf(portrait));
  const options = coverOptions(group, state.status === 'ready' ? state.data : []);

  return (
    <form
      class="token-menu-disguise"
      aria-label={`Disfrazar la ficha de ${label}`}
      onSubmit={(event) => {
        event.preventDefault();
        onDisguise({ label: name.trim() || called, portrait });
      }}
    >
      <label>
        Nombre que verá el grupo
        <input
          type="text"
          class="control"
          autocomplete="off"
          value={name}
          placeholder={called}
          maxLength={MAX_LABEL_LENGTH}
          onInput={(event) => setName(event.currentTarget.value)}
        />
      </label>
      <label>
        Imágenes de
        <select
          class="control"
          value={group}
          onChange={(event) => setGroup(event.currentTarget.value as CoverGroup)}
        >
          {COVER_GROUPS.map(({ id, name: groupName }) => (
            <option key={id} value={id}>
              {groupName}
            </option>
          ))}
        </select>
      </label>
      <fieldset class="disguise-gallery">
        <legend>Lo que verá</legend>
        <label class="disguise-none">
          <input
            type="radio"
            name="disguise-portrait"
            checked={portrait === null}
            onChange={() => {
              setPortrait(null);
              setCalled('');
            }}
          />
          Solo la inicial
        </label>
        {options.map((option) => (
          <label key={option.id} class="disguise-option" title={option.name}>
            <input
              type="radio"
              name="disguise-portrait"
              class="visually-hidden"
              checked={portrait === option.id}
              onChange={() => {
                setPortrait(option.id);
                setCalled(option.called);
              }}
            />
            <img src={pictureOf(option.id)} alt={option.name} loading="lazy" />
          </label>
        ))}
      </fieldset>
      {group === 'creatures' && state.status === 'loading' ? (
        <p class="token-menu-notice">Buscando criaturas…</p>
      ) : null}
      {group === 'creatures' && state.status === 'failed' ? (
        <>
          <p class="token-menu-notice form-error" role="alert">
            No se han podido cargar las criaturas.
          </p>
          <button type="button" class="button button-quiet" onClick={retry}>
            Reintentar
          </button>
        </>
      ) : null}
      <button type="submit" class="button">
        Guardar
      </button>
      <button type="button" class="button button-quiet" onClick={onBack}>
        Cancelar
      </button>
    </form>
  );
}
