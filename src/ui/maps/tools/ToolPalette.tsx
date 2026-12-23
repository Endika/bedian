import { TOOL_KEYS } from '../../../application/board/editor/keyboard';
import {
  DOOR_STATE_LABELS,
  TERRAIN_LABELS,
  TOOL_GROUPS,
  TOOL_LABELS,
  type ToolId,
  type ToolSettings,
} from '../../../application/board/editor/tools';
import { counted } from '../../../application/shared/plural';
import type { DoorState, Terrain } from '../../../domain/board/GridMap';
import { EditorIcon } from '../icons';

import { AmbienceTool } from './AmbienceTool';
import { FloorTool } from './FloorTool';
import { LightTool } from './LightTool';
import { PropTool } from './PropTool';
import { ShapeTool } from './ShapeTool';
import { TokenTool } from './TokenTool';
import { ZoneTool } from './ZoneTool';

const EDGE_HINT =
  'Arrastra sobre las líneas de la cuadrícula; el trazo sigue la primera dirección que tome.';

/** What each tool does, said in the tooltip of the rail and in the status line at the foot of the plan. */
const TOOL_HINTS: Readonly<Record<ToolId, string>> = {
  select: 'Toca una zona, una luz, una ficha o un objeto para editarlo; arrástralo para moverlo.',
  wall: EDGE_HINT,
  door: EDGE_HINT,
  window: EDGE_HINT,
  secretDoor: EDGE_HINT,
  shape:
    'Arrastra para trazar una línea entre dos esquinas; con círculo, arco o relleno, pulsa en el centro y arrastra hasta el radio.',
  eraser: 'Arrastra sobre muros, puertas y ventanas para quitarlos.',
  terrain: 'Toca o arrastra por las casillas para pintar el terreno elegido.',
  floor:
    'Toca o arrastra para pintar el suelo; con «Rellenar zona», toca una casilla y se llena la sala entera.',
  zone: 'Arrastra por las casillas para pintar la zona.',
  light: 'Toca una casilla para poner la luz.',
  token: 'Toca una casilla para poner la ficha.',
  prop: 'Elige un objeto del catálogo y toca una casilla para ponerlo; R lo gira.',
  ambience: 'Arrastra por las casillas para pintar agua, niebla, lluvia o polvo.',
};

/** The id of the status line that says what the tool in hand does. */
const TOOL_HINT_ID = 'map-tool-hint';

const WITH_OPTIONS: ReadonlySet<ToolId> = new Set([
  'door',
  'secretDoor',
  'shape',
  'terrain',
  'floor',
  'zone',
  'light',
  'token',
  'prop',
  'ambience',
]);

type Props = {
  settings: ToolSettings;
  /** The name of the zone the zone tool is painting on, if any. */
  activeZone: string | null;
  /** How many secret doors no find could reveal: no secret zone reaches them. */
  unfindable: number;
  onChange(settings: ToolSettings): void;
  onNewZone(): void;
  onFindable(): void;
};

const DOOR_STATES = Object.keys(DOOR_STATE_LABELS) as DoorState[];
const TERRAINS = Object.keys(TERRAIN_LABELS) as Terrain[];
const KEY_OF = Object.fromEntries(
  Object.entries(TOOL_KEYS).map(([letter, tool]) => [tool, letter.toUpperCase()]),
) as Record<ToolId, string>;

function Choice({ label, pressed, onPick }: { label: string; pressed: boolean; onPick(): void }) {
  return (
    <button type="button" class="tool" aria-pressed={pressed} onClick={onPick}>
      {label}
    </button>
  );
}

/**
 * The tools as a rail of icons down the side of the plan, each with its name, key and what it does in a
 * tooltip, and, for the tools that have options, a flyout beside the button in hand.
 */
export function ToolPalette({
  settings,
  activeZone,
  unfindable,
  onChange,
  onNewZone,
  onFindable,
}: Props) {
  const { tool } = settings;
  const isDoor = tool === 'door' || tool === 'secretDoor';
  return (
    <>
      <fieldset class="map-rail">
        <legend class="visually-hidden">Herramientas</legend>
        {TOOL_GROUPS.map(({ label, tools }) => (
          <fieldset key={label} class="rail-group">
            <legend class="rail-heading">{label}</legend>
            <div class="rail-items">
              {tools.map((id) => (
                <button
                  key={id}
                  type="button"
                  class="rail-tool"
                  aria-label={TOOL_LABELS[id]}
                  aria-pressed={tool === id}
                  aria-keyshortcuts={KEY_OF[id]}
                  aria-describedby={tool === id ? TOOL_HINT_ID : undefined}
                  data-tip={`${TOOL_LABELS[id]} · ${KEY_OF[id]}`}
                  data-hint={TOOL_HINTS[id]}
                  onClick={() => onChange({ ...settings, tool: id })}
                >
                  <EditorIcon name={id} />
                  <span class="rail-label" aria-hidden="true">
                    {TOOL_LABELS[id]}
                  </span>
                </button>
              ))}
            </div>
          </fieldset>
        ))}
      </fieldset>
      {WITH_OPTIONS.has(tool) ? (
        <section class="map-options" aria-label={`Opciones de ${TOOL_LABELS[tool].toLowerCase()}`}>
          <p class="map-options-title">{TOOL_LABELS[tool]}</p>
          {isDoor ? (
            <fieldset class="tool-group">
              <legend class="visually-hidden">Estado de la puerta</legend>
              {DOOR_STATES.map((state) => (
                <Choice
                  key={state}
                  label={DOOR_STATE_LABELS[state]}
                  pressed={settings.doorState === state}
                  onPick={() => onChange({ ...settings, doorState: state })}
                />
              ))}
            </fieldset>
          ) : null}
          {tool === 'secretDoor' ? (
            <div class="secret-door-find">
              <button
                type="button"
                class="tool"
                disabled={unfindable === 0}
                aria-describedby="secret-door-find-hint"
                onClick={onFindable}
              >
                Que se pueda encontrar
              </button>
              <p class="tool-hint" id="secret-door-find-hint">
                {unfindable === 0
                  ? 'Cada puerta secreta tiene ya una zona que la deja encontrar.'
                  : `${counted(unfindable, 'puerta secreta aún no se puede', 'puertas secretas aún no se pueden')} encontrar. Se crea una zona de secreto con CD 15 a cada lado de la puerta; la CD y la pista se cambian después.`}
              </p>
            </div>
          ) : null}
          {tool === 'terrain' ? (
            <>
              <fieldset class="tool-group">
                <legend class="visually-hidden">Tipo de terreno</legend>
                {TERRAINS.map((terrain) => (
                  <Choice
                    key={terrain}
                    label={TERRAIN_LABELS[terrain]}
                    pressed={settings.terrain === terrain}
                    onPick={() => onChange({ ...settings, terrain })}
                  />
                ))}
              </fieldset>
              <fieldset class="tool-group">
                <legend class="visually-hidden">Pincel</legend>
                <Choice
                  label="Pincel de 1 casilla"
                  pressed={settings.brush === 1}
                  onPick={() => onChange({ ...settings, brush: 1 })}
                />
                <Choice
                  label="Pincel de 3×3"
                  pressed={settings.brush === 3}
                  onPick={() => onChange({ ...settings, brush: 3 })}
                />
              </fieldset>
            </>
          ) : null}
          {tool === 'shape' ? <ShapeTool settings={settings} onChange={onChange} /> : null}
          {tool === 'floor' ? <FloorTool settings={settings} onChange={onChange} /> : null}
          {tool === 'zone' ? (
            <ZoneTool
              settings={settings}
              active={activeZone}
              onChange={onChange}
              onNewZone={onNewZone}
            />
          ) : null}
          {tool === 'ambience' ? <AmbienceTool settings={settings} onChange={onChange} /> : null}
          {tool === 'light' ? <LightTool settings={settings} onChange={onChange} /> : null}
          {tool === 'token' ? <TokenTool settings={settings} onChange={onChange} /> : null}
          {tool === 'prop' ? <PropTool settings={settings} onChange={onChange} /> : null}
        </section>
      ) : null}
      <p class="map-status" id={TOOL_HINT_ID}>
        <strong>{TOOL_LABELS[tool]}</strong> {TOOL_HINTS[tool]}
      </p>
    </>
  );
}
