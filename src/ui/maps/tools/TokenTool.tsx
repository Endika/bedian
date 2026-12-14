import { useState } from 'preact/hooks';
import {
  CATEGORY_LABELS,
  PLACEABLE_SIDES,
  type PlaceableSide,
  SIDE_LABELS,
} from '../../../application/board/editor/entities';
import { categoryOfMonster, findMonsters } from '../../../application/board/editor/monsterPicker';
import type { ToolSettings } from '../../../application/board/editor/tools';
import { monsterListing } from '../../../application/compendium/listings';
import { LOAD_ERROR } from '../../../application/compendium/messages';
import {
  FOOTPRINT_OF,
  MAX_LABEL_LENGTH,
  SIZE_CATEGORIES,
  type SizeCategory,
} from '../../../domain/board/GridMap';
import { useLoad } from '../../pages/compendium/useLoad';
import { useServices } from '../../services/ServicesProvider';

type Props = { settings: ToolSettings; onChange(settings: ToolSettings): void };

const categoryText = (category: SizeCategory): string =>
  `${CATEGORY_LABELS[category]} (${FOOTPRINT_OF[category]}×${FOOTPRINT_OF[category]})`;

/** The searchable monsters of the compendium, loaded when the picker opens and not before. */
function MonsterPicker({ settings, onChange }: Props) {
  const { compendium } = useServices();
  const { state, retry } = useLoad(
    async () => monsterListing(await compendium.monsters()),
    [compendium],
  );
  const [query, setQuery] = useState('');
  const token = settings.token;

  if (state.status === 'failed') {
    return (
      <div class="map-notice" role="alert">
        <p>{LOAD_ERROR}</p>
        <button type="button" class="tool" onClick={retry}>
          Reintentar
        </button>
      </div>
    );
  }
  if (state.status === 'loading') {
    return (
      <p class="map-notice" role="status">
        Abriendo el bestiario…
      </p>
    );
  }
  const { shown, total } = findMonsters(state.data.entries, query);
  return (
    <div class="token-picker">
      <label class="field-inline">
        Buscar monstruo
        <input
          type="search"
          value={query}
          autocomplete="off"
          onInput={(event) => setQuery(event.currentTarget.value)}
        />
      </label>
      <p class="tool-hint" role="status">
        {total === 0
          ? 'Ningún monstruo se llama así.'
          : total > shown.length
            ? `Mostrando ${shown.length} de ${total}: escribe más para acotar.`
            : `${total} ${total === 1 ? 'monstruo' : 'monstruos'}.`}
      </p>
      <ul class="picker-list" aria-label="Monstruos del bestiario">
        {shown.map((monster) => (
          <li key={monster.id}>
            <button
              type="button"
              class="tool picker-item"
              aria-pressed={token.monsterId === monster.id}
              onClick={() =>
                onChange({
                  ...settings,
                  token: {
                    ...token,
                    source: 'compendium',
                    monsterId: monster.id,
                    name: monster.name,
                    category: categoryOfMonster(monster),
                  },
                })
              }
            >
              <span>{monster.name}</span>
              <span class="picker-meta">{monster.summary}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TokenTool({ settings, onChange }: Props) {
  const { token } = settings;
  const patch = (change: Partial<typeof token>) =>
    onChange({ ...settings, token: { ...token, ...change } });
  return (
    <div class="token-tool">
      <fieldset class="tool-group">
        <legend class="visually-hidden">Origen de la ficha</legend>
        <button
          type="button"
          class="tool"
          aria-pressed={token.source === 'compendium'}
          onClick={() =>
            token.source !== 'compendium' &&
            patch({ source: 'compendium', name: '', monsterId: null })
          }
        >
          Del bestiario
        </button>
        <button
          type="button"
          class="tool"
          aria-pressed={token.source === 'generic'}
          onClick={() =>
            token.source !== 'generic' && patch({ source: 'generic', name: '', monsterId: null })
          }
        >
          Genérico
        </button>
      </fieldset>
      {token.source === 'generic' ? (
        <label class="field-inline">
          Nombre de la ficha
          <input
            type="text"
            value={token.name}
            maxLength={MAX_LABEL_LENGTH}
            autocomplete="off"
            onInput={(event) => patch({ name: event.currentTarget.value })}
          />
        </label>
      ) : (
        <MonsterPicker settings={settings} onChange={onChange} />
      )}
      <div class="token-options">
        <label class="field-inline">
          Tamaño de la ficha nueva
          <select
            class="control"
            value={token.category}
            onChange={(event) => patch({ category: event.currentTarget.value as SizeCategory })}
          >
            {SIZE_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {categoryText(category)}
              </option>
            ))}
          </select>
        </label>
        <label class="field-inline">
          Bando de la ficha nueva
          <select
            class="control"
            value={token.side}
            onChange={(event) => patch({ side: event.currentTarget.value as PlaceableSide })}
          >
            {PLACEABLE_SIDES.map((side) => (
              <option key={side} value={side}>
                {SIDE_LABELS[side]}
              </option>
            ))}
          </select>
        </label>
        <label class="check-inline">
          <input
            type="checkbox"
            checked={token.hidden}
            onChange={(event) => patch({ hidden: event.currentTarget.checked })}
          />
          Ficha nueva oculta para el grupo
        </label>
      </div>
      <p class="tool-hint">
        {token.name === ''
          ? 'Elige un monstruo o escribe un nombre y toca una casilla para ponerlo. Los del grupo se colocan al empezar la partida.'
          : `Se pondrá «${token.name}», ${CATEGORY_LABELS[token.category].toLowerCase()}, en la casilla que toques.`}
      </p>
    </div>
  );
}
