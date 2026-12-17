import {
  DIAGONAL_LABELS,
  SHAPE_EDGE_LABELS,
  SHAPE_LABELS,
  type ShapeEdge,
  type ShapeKind,
} from '../../../application/board/editor/shapes';
import type { ToolSettings } from '../../../application/board/editor/tools';
import type { Diagonal } from '../../../domain/board/GridMap';

type Props = {
  settings: ToolSettings;
  onChange(settings: ToolSettings): void;
};

const SHAPES = Object.keys(SHAPE_LABELS) as ShapeKind[];
const EDGES = Object.keys(SHAPE_EDGE_LABELS) as ShapeEdge[];
const DIAGONALS = Object.keys(DIAGONAL_LABELS) as Diagonal[];

const SHAPE_HINTS: Readonly<Record<ShapeKind, string>> = {
  line: 'Pulsa en una esquina de la cuadrícula y arrastra hasta otra: se traza la recta con lados y, en los escalones, muros en diagonal.',
  circle:
    'Pulsa en el centro (una esquina o el medio de una casilla) y arrastra hasta el radio: se traza el anillo de lados, con muros en diagonal en los escalones.',
  arc: 'Como el círculo, pero solo entre los dos ángulos: 0° es el este y crecen en el sentido de las agujas del reloj (90° es el sur).',
  disc: 'Pulsa en el centro y arrastra hasta el radio: las casillas de dentro pasan a ser terreno intransitable, para una fuente o una columna. No bloquea la vista.',
  diagonal:
    'Pulsa una casilla, o arrastra en línea recta, para cruzarla con un muro de esquina a esquina. Cuenta como sólida: nadie entra en ella, y bloquea la vista y la luz.',
};

/** The number the person typed as whole degrees, or null while it is not one. */
function degrees(text: string): number | null {
  const value = Number.parseInt(text, 10);
  return Number.isFinite(value) ? value : null;
}

/** The options of the shape tool: what to draw, what its edges are, and for an arc where it starts and ends. */
export function ShapeTool({ settings, onChange }: Props) {
  const lays = settings.shape !== 'disc' && settings.shape !== 'diagonal';
  const windows = settings.shapeEdge === 'window';
  const smooths = settings.smooth && !windows;
  const angle = (field: 'arcFrom' | 'arcTo') => (event: Event) => {
    const value = degrees((event.currentTarget as HTMLInputElement).value);
    if (value !== null) onChange({ ...settings, [field]: value });
  };
  return (
    <>
      <fieldset class="tool-group">
        <legend class="visually-hidden">Forma</legend>
        {SHAPES.map((shape) => (
          <button
            key={shape}
            type="button"
            class="tool"
            aria-pressed={settings.shape === shape}
            onClick={() => onChange({ ...settings, shape })}
          >
            {SHAPE_LABELS[shape]}
          </button>
        ))}
      </fieldset>
      {lays ? (
        <fieldset class="tool-group">
          <legend class="visually-hidden">Qué se traza</legend>
          {EDGES.map((shapeEdge) => (
            <button
              key={shapeEdge}
              type="button"
              class="tool"
              aria-pressed={settings.shapeEdge === shapeEdge}
              onClick={() => onChange({ ...settings, shapeEdge })}
            >
              {SHAPE_EDGE_LABELS[shapeEdge]}
            </button>
          ))}
        </fieldset>
      ) : null}
      {lays ? (
        <div class="token-options">
          <label class="check-inline">
            <input
              type="checkbox"
              checked={smooths}
              disabled={windows}
              onChange={(event) => onChange({ ...settings, smooth: event.currentTarget.checked })}
            />
            Suavizar con diagonales
          </label>
        </div>
      ) : null}
      {settings.shape === 'diagonal' ? (
        <fieldset class="tool-group">
          <legend class="visually-hidden">Qué se traza</legend>
          {DIAGONALS.map((diagonal) => (
            <button
              key={diagonal}
              type="button"
              class="tool"
              aria-pressed={settings.diagonal === diagonal}
              onClick={() => onChange({ ...settings, diagonal })}
            >
              {DIAGONAL_LABELS[diagonal]}
            </button>
          ))}
        </fieldset>
      ) : null}
      {settings.shape === 'arc' ? (
        <div class="token-options">
          <label class="field-inline">
            Desde (grados)
            <input
              type="number"
              class="control"
              step={15}
              value={settings.arcFrom}
              onInput={angle('arcFrom')}
            />
          </label>
          <label class="field-inline">
            Hasta (grados)
            <input
              type="number"
              class="control"
              step={15}
              value={settings.arcTo}
              onInput={angle('arcTo')}
            />
          </label>
        </div>
      ) : null}
      <p class="tool-hint">{SHAPE_HINTS[settings.shape]}</p>
      {lays && windows ? (
        <p class="tool-hint">Las ventanas no tienen diagonal: se trazan en escalera.</p>
      ) : null}
    </>
  );
}
