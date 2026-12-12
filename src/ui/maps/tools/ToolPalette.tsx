import {
  DOOR_STATE_LABELS,
  TERRAIN_LABELS,
  TOOL_LABELS,
  TOOL_ORDER,
  type ToolSettings,
} from '../../../application/board/editor/tools';
import type { DoorState, Terrain } from '../../../domain/board/GridMap';

import { LightTool } from './LightTool';
import { TokenTool } from './TokenTool';
import { ZoneTool } from './ZoneTool';

type Props = {
  settings: ToolSettings;
  /** The name of the zone the zone tool is painting on, if any. */
  activeZone: string | null;
  onChange(settings: ToolSettings): void;
  onNewZone(): void;
};

const DOOR_STATES = Object.keys(DOOR_STATE_LABELS) as DoorState[];
const TERRAINS = Object.keys(TERRAIN_LABELS) as Terrain[];

function Choice({ label, pressed, onPick }: { label: string; pressed: boolean; onPick(): void }) {
  return (
    <button type="button" class="tool" aria-pressed={pressed} onClick={onPick}>
      {label}
    </button>
  );
}

export function ToolPalette({ settings, activeZone, onChange, onNewZone }: Props) {
  const { tool } = settings;
  const isDoor = tool === 'door' || tool === 'secretDoor';
  return (
    <div class="tool-groups">
      <fieldset class="tool-group">
        <legend class="visually-hidden">Herramientas</legend>
        {TOOL_ORDER.map((id) => (
          <Choice
            key={id}
            label={TOOL_LABELS[id]}
            pressed={tool === id}
            onPick={() => onChange({ ...settings, tool: id })}
          />
        ))}
      </fieldset>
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
      {tool === 'zone' ? (
        <ZoneTool
          settings={settings}
          active={activeZone}
          onChange={onChange}
          onNewZone={onNewZone}
        />
      ) : null}
      {tool === 'light' ? <LightTool settings={settings} onChange={onChange} /> : null}
      {tool === 'token' ? <TokenTool settings={settings} onChange={onChange} /> : null}
      {tool === 'select' ? (
        <p class="tool-hint">
          Toca una zona, una luz o una ficha para elegirla y editarla; arrastra una ficha o una luz
          para moverla.
        </p>
      ) : null}
    </div>
  );
}
