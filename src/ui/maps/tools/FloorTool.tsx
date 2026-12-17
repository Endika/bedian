import { MATERIAL_LABELS } from '../../../application/board/editor/floor';
import type { ToolSettings } from '../../../application/board/editor/tools';
import { MATERIALS } from '../../../domain/board/GridMap';
import { swatchOf } from '../floorTextures';

type Props = {
  settings: ToolSettings;
  onChange(settings: ToolSettings): void;
};

/** The palette of the floor: a swatch and the Spanish name of each material, the way to lay it and the brush. */
export function FloorTool({ settings, onChange }: Props) {
  const filling = settings.floorMode === 'fill';
  return (
    <>
      <fieldset class="tool-group floor-palette">
        <legend class="visually-hidden">Material del suelo</legend>
        {MATERIALS.map((material) => (
          <button
            key={material}
            type="button"
            class="tool floor-choice"
            aria-pressed={settings.material === material}
            onClick={() => onChange({ ...settings, material })}
          >
            <span
              class="floor-swatch"
              aria-hidden="true"
              style={{ background: swatchOf(material) }}
            />
            {MATERIAL_LABELS[material]}
          </button>
        ))}
        <button
          type="button"
          class="tool floor-choice"
          aria-pressed={settings.material === null}
          onClick={() => onChange({ ...settings, material: null })}
        >
          <span class="floor-swatch floor-swatch-none" aria-hidden="true" />
          Sin material
        </button>
      </fieldset>
      <fieldset class="tool-group">
        <legend class="visually-hidden">Cómo se pinta</legend>
        <button
          type="button"
          class="tool"
          aria-pressed={!filling}
          onClick={() => onChange({ ...settings, floorMode: 'brush' })}
        >
          Pincel
        </button>
        <button
          type="button"
          class="tool"
          aria-pressed={filling}
          onClick={() => onChange({ ...settings, floorMode: 'fill' })}
        >
          Rellenar zona
        </button>
      </fieldset>
      <fieldset class="tool-group">
        <legend class="visually-hidden">Pincel</legend>
        <button
          type="button"
          class="tool"
          aria-pressed={settings.brush === 1}
          aria-disabled={filling}
          onClick={() => !filling && onChange({ ...settings, brush: 1 })}
        >
          Pincel de 1 casilla
        </button>
        <button
          type="button"
          class="tool"
          aria-pressed={settings.brush === 3}
          aria-disabled={filling}
          onClick={() => !filling && onChange({ ...settings, brush: 3 })}
        >
          Pincel de 3×3
        </button>
      </fieldset>
      <p class="tool-hint">
        Cada material trae su regla: barro, hielo, nieve y agua poco profunda son terreno difícil,
        el agua profunda es agua y la lava es intransitable. Cámbiala después con Terreno. «Sin
        material» quita el dibujo y su regla; una regla que cambiaste a mano con Terreno se queda.
        Rellenar zona se detiene en muros, puertas y ventanas, y no pisa lo que tenga otro terreno.
      </p>
    </>
  );
}
