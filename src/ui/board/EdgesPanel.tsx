import { useState } from 'preact/hooks';
import {
  DOOR_STATE_LABELS,
  isEdgeTool,
  TOOL_LABELS,
  TOOL_ORDER,
  type ToolId,
} from '../../application/board/editor/tools';
import { EDGES_HINT } from '../../application/board/table/tableMessages';
import type { DoorState } from '../../domain/board/GridMap';

type Props = {
  tool: ToolId;
  doorState: DoorState;
  marked: number;
  canUndo: boolean;
  /** Null when the board has nothing to carry back to its library map. */
  onSaveOriginal: (() => void) | null;
  onTool(tool: ToolId): void;
  onDoorState(state: DoorState): void;
  onApply(): void;
  onUndo(): void;
  onClose(): void;
};

const hasState = (tool: ToolId): boolean => tool === 'door' || tool === 'secretDoor';

export function EdgesPanel({
  tool,
  doorState,
  marked,
  canUndo,
  onTool,
  onDoorState,
  onApply,
  onUndo,
  onSaveOriginal,
  onClose,
}: Props) {
  const [explained, setExplained] = useState(false);
  return (
    <fieldset class="table-fog-bar">
      <legend class="visually-hidden">Editar paredes</legend>
      <div class="table-fog-row">
        {TOOL_ORDER.filter(isEdgeTool).map((option) => (
          <button
            key={option}
            type="button"
            class="tool"
            aria-pressed={tool === option}
            onClick={() => onTool(option)}
          >
            {TOOL_LABELS[option]}
          </button>
        ))}
      </div>
      {hasState(tool) ? (
        <div class="table-fog-row">
          {(Object.keys(DOOR_STATE_LABELS) as DoorState[]).map((option) => (
            <button
              key={option}
              type="button"
              class="tool"
              aria-pressed={doorState === option}
              onClick={() => onDoorState(option)}
            >
              {DOOR_STATE_LABELS[option]}
            </button>
          ))}
        </div>
      ) : null}
      <div class="table-fog-row">
        <button
          type="button"
          class="button"
          aria-disabled={marked === 0 ? 'true' : undefined}
          onClick={onApply}
        >
          Aplicar
        </button>
        <button
          type="button"
          class="button button-quiet"
          aria-disabled={canUndo ? undefined : 'true'}
          onClick={onUndo}
        >
          Deshacer el último cambio
        </button>
        <button
          type="button"
          class="button button-quiet"
          aria-expanded={explained}
          aria-controls="edges-hint"
          onClick={() => setExplained(!explained)}
        >
          Ayuda
        </button>
        <button type="button" class="button button-quiet" onClick={onClose}>
          Cerrar
        </button>
      </div>
      {onSaveOriginal ? (
        <div class="table-fog-row">
          <button type="button" class="button" onClick={onSaveOriginal}>
            Guardar también en el mapa original
          </button>
        </div>
      ) : null}
      {explained ? (
        <p id="edges-hint" class="form-note table-fog-hint">
          {EDGES_HINT}
        </p>
      ) : null}
    </fieldset>
  );
}
