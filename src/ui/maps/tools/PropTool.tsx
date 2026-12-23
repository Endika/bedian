import { useState } from 'preact/hooks';
import { nextRotation } from '../../../application/board/editor/commands/props';
import {
  PROP_TAG_LABELS,
  propSizeText,
  propsMatching,
} from '../../../application/board/editor/propPicker';
import type { ToolSettings } from '../../../application/board/editor/tools';
import { PROP_TAGS, type PropTag, propById } from '../../../domain/board/propCatalog';
import { PropIcon } from '../PropIcon';

type Props = { settings: ToolSettings; onChange(settings: ToolSettings): void };

/** The catalogue of props: filtered by place and by name; a prop picked is in hand until it is picked again. */
export function PropTool({ settings, onChange }: Props) {
  const [tag, setTag] = useState<PropTag | null>(null);
  const [query, setQuery] = useState('');
  const { propId, rotation } = settings.prop;
  const held = propId === null ? null : propById(propId);
  const shown = propsMatching(tag, query);
  const patch = (change: Partial<ToolSettings['prop']>) =>
    onChange({ ...settings, prop: { ...settings.prop, ...change } });
  return (
    <div class="prop-tool">
      <label class="prop-search">
        <span class="visually-hidden">Buscar un objeto</span>
        <input
          type="search"
          placeholder="Buscar un objeto"
          value={query}
          onInput={(event) => setQuery(event.currentTarget.value)}
        />
      </label>
      <fieldset class="tool-group">
        <legend class="visually-hidden">Lugar</legend>
        <button type="button" class="tool" aria-pressed={tag === null} onClick={() => setTag(null)}>
          Todos
        </button>
        {PROP_TAGS.map((each) => (
          <button
            key={each}
            type="button"
            class="tool"
            aria-pressed={tag === each}
            onClick={() => setTag(each)}
          >
            {PROP_TAG_LABELS[each]}
          </button>
        ))}
      </fieldset>
      <ul class="prop-list" aria-label="Objetos">
        {shown.map((prop) => (
          <li key={prop.id}>
            <button
              type="button"
              class="tool prop-choice"
              aria-pressed={propId === prop.id}
              onClick={() => patch({ propId: propId === prop.id ? null : prop.id })}
            >
              <PropIcon icon={prop.icon} />
              <span>
                {prop.name}
                <small>{propSizeText(prop)}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {shown.length === 0 ? <p class="tool-hint">Ningún objeto se llama así.</p> : null}
      <div class="prop-hand">
        <button
          type="button"
          class="tool"
          disabled={held === null}
          onClick={() => patch({ rotation: nextRotation(rotation) })}
        >
          Girar (R)
        </button>
        <span role="status">{held ? `${held.name}, girado ${rotation}°` : 'Nada en la mano'}</span>
      </div>
      <p class="tool-hint">
        Toca una casilla para poner el objeto con su esquina de arriba a la izquierda en ella; toca
        uno ya puesto para elegirlo, moverlo o girarlo.
      </p>
    </div>
  );
}
