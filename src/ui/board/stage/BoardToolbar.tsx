import { useState } from 'preact/hooks';
import {
  fitView,
  MAX_CELL_PX,
  MIN_CELL_PX,
  NO_INSET,
  type Size,
  stepZoom,
  type View,
  zoomPercent,
} from '../../../application/board/editor/viewport';
import { searchWhy } from '../../../application/board/secrets/searchText';
import type { BoardScene } from '../../../application/board/table/boardScene';
import {
  castOffer,
  MAP_TOOLS_LABEL,
  mapToolsShown,
} from '../../../application/board/table/boardToolbar';
import { centerOn } from '../../../application/board/table/centerView';
import {
  AMBIENT_COMBAT_TIP,
  AMBIENT_TIP,
  FREE_MOVE_OFF_TIP,
  FREE_MOVE_ON_TIP,
} from '../../../application/board/table/tableMessages';
import {
  type ViewpointOption,
  viewpointInitial,
} from '../../../application/board/table/viewpoints';
import type { BoardToken } from '../../../domain/board/BoardToken';
import { EditorIcon } from '../../maps/icons';
import type { GmTools } from '../useGmTools';
import type { Search } from '../useSearch';
import type { useSecrets } from '../useSecrets';
import { ToolButton } from './ToolButton';

type Secrets = ReturnType<typeof useSecrets>;

/** A panel at the side of the board, and the button that opens it. */
export type SidePanel = { id: string; open: boolean; set(open: boolean): void };

type StartProps = {
  gm: GmTools;
  pieces: SidePanel;
  tools: SidePanel;
  options: readonly ViewpointOption[];
  viewer: string;
  onViewer(viewer: string): void;
};

/** The pieces, the tools of the map, the townsfolk and where the game master looks from. */
function StartTools({ gm, pieces, tools, options, viewer, onViewer }: StartProps) {
  const cast = castOffer(gm.pending);
  return (
    <div class="table-board-start">
      {cast ? (
        <button
          type="button"
          class="button table-board-cast"
          aria-controls={pieces.id}
          onClick={() => pieces.set(true)}
        >
          {cast}
        </button>
      ) : null}
      <ToolButton
        icon="pieces"
        text="Fichas"
        opens={pieces}
        onClick={() => pieces.set(!pieces.open)}
      />
      <ToolButton
        icon="wall"
        class="less-used"
        text={MAP_TOOLS_LABEL}
        opens={tools}
        onClick={() => tools.set(!tools.open)}
      />
      <ToolButton
        icon="walk"
        class="less-used"
        label="Mover el ambiente"
        off={gm.ambient.still}
        tip={gm.ambient.still ? AMBIENT_COMBAT_TIP : AMBIENT_TIP}
        onClick={gm.ambient.walk}
      />
      <label class="table-board-eye less-used">
        <EditorIcon name="eye" size={20} />
        <span class="table-board-eye-initial" aria-hidden="true">
          {viewpointInitial(options, viewer)}
        </span>
        <span class="visually-hidden">Ver como</span>
        <select
          class="control"
          value={viewer}
          onChange={(event) => onViewer(event.currentTarget.value)}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

type MapToolsProps = {
  id: string;
  gm: GmTools;
  secrets: Secrets;
  secretsId: string;
  whole: boolean;
};

/** What is found out, the tokens as a group, the fog and the walls. */
function MapTools({ id, gm, secrets, secretsId, whole }: MapToolsProps) {
  const { group, fog, edges } = gm;
  const noneChosen = group.chosenCount === 0;
  return (
    <fieldset class="table-board-group" id={id}>
      <legend class="visually-hidden">{MAP_TOOLS_LABEL}</legend>
      <ToolButton
        icon="secrets"
        text="Secretos"
        opens={{ id: secretsId, open: secrets.panelOpen }}
        onClick={secrets.togglePanel}
      />
      <ToolButton
        icon="choose"
        label="Elegir fichas"
        pressed={group.choosing}
        tip="Elegir fichas · Mayús y clic"
        onClick={group.toggleChoosing}
      />
      <ToolButton
        icon="copy"
        label="Copiar las fichas elegidas"
        off={noneChosen}
        tip="Copiar · Ctrl+C"
        onClick={group.copy}
      />
      <ToolButton
        icon="cut"
        label="Cortar las fichas elegidas"
        off={noneChosen}
        tip="Cortar · Ctrl+X"
        onClick={group.cut}
      />
      <ToolButton
        icon="paste"
        label="Pegar las fichas"
        off={!group.clipboard}
        tip="Pegar · Ctrl+V"
        onClick={group.startPasting}
      />
      <ToolButton
        icon="fog"
        label="Niebla"
        pressed={fog.on}
        off={!fog.hasFog}
        tip={fog.hasFog ? 'Niebla · pincel' : 'Este tablero no tiene niebla'}
        onClick={fog.toggle}
      />
      <ToolButton
        icon="wall"
        label="Editar paredes"
        pressed={edges.on}
        off={!whole}
        tip={whole ? 'Editar paredes' : 'Para editar paredes, mira como máster'}
        onClick={edges.toggle}
      />
    </fieldset>
  );
}

type ViewToolsProps = {
  gm: GmTools;
  scene: BoardScene;
  seen: View;
  screen: Size;
  onView(view: View): void;
  search: Search;
  /** The token that would look for what is hidden, when the person may look with it. */
  searcher: BoardToken | null;
  freeMove: boolean;
  onFreeMove(free: boolean): void;
  mayUndo: boolean;
};

/** How the board is seen, and what is done from it at any time. */
function ViewTools({
  gm,
  scene,
  seen,
  screen,
  onView,
  search,
  searcher,
  freeMove,
  onFreeMove,
  mayUndo,
}: ViewToolsProps) {
  const { map, mine } = scene;
  const { cellPx } = seen;
  const searching = searcher ? `Buscar con ${searcher.label}` : null;
  return (
    <fieldset class="table-board-tools">
      <legend class="visually-hidden">Vista del tablero</legend>
      <ToolButton
        icon="zoomOut"
        class="zoom-step"
        label="Alejar"
        off={cellPx <= MIN_CELL_PX}
        tip="Alejar · −"
        onClick={() => cellPx > MIN_CELL_PX && onView(stepZoom(seen, -1, screen))}
      />
      <output class="zoom-readout" aria-label="Zoom">
        {zoomPercent(cellPx)} %
      </output>
      <ToolButton
        icon="zoomIn"
        class="zoom-step"
        label="Acercar"
        off={cellPx >= MAX_CELL_PX}
        tip="Acercar · +"
        onClick={() => cellPx < MAX_CELL_PX && onView(stepZoom(seen, 1, screen))}
      />
      <ToolButton
        icon="fit"
        label="Ver todo el tablero"
        text="Ver todo"
        tip="Ver todo el tablero · 0"
        onClick={() => onView(fitView(map, screen, NO_INSET))}
      />
      <ToolButton
        icon="search"
        label={searching ?? 'Buscar'}
        text="Buscar"
        off={!searcher || search.busy}
        tip={searching ?? searchWhy(gm.isGm)}
        onClick={() => searcher && search.search(searcher)}
      />
      {gm.isGm ? (
        <>
          <ToolButton
            icon="free"
            class="less-used"
            label="Movimiento libre"
            pressed={freeMove}
            tip={freeMove ? FREE_MOVE_ON_TIP : FREE_MOVE_OFF_TIP}
            onClick={() => onFreeMove(!freeMove)}
          />
          <ToolButton
            icon="undo"
            class="less-used"
            label="Deshacer el último movimiento"
            off={!mayUndo}
            tip="Deshacer el último movimiento"
            onClick={gm.undo}
          />
        </>
      ) : null}
      {mine ? (
        <ToolButton
          icon="center"
          label="Centrar en mi ficha"
          text="Centrar"
          tip="Centrar en mi ficha"
          onClick={() => onView(centerOn(seen, mine, screen))}
        />
      ) : null}
    </fieldset>
  );
}

type Props = Omit<StartProps, 'tools'> &
  ViewToolsProps & { toolsId: string; secrets: Secrets; secretsId: string; whole: boolean };

export function BoardToolbar(props: Props) {
  const { gm, secrets, secretsId, toolsId, whole } = props;
  const [asked, setAsked] = useState(false);
  const [more, setMore] = useState(false);
  const open =
    gm.isGm &&
    mapToolsShown(asked, [
      gm.group.choosing,
      gm.group.pasting !== null,
      gm.fog.on,
      gm.edges.on,
      secrets.panelOpen,
    ]);
  return (
    <div class="table-board-bar" data-more={more || open}>
      {gm.isGm ? <StartTools {...props} tools={{ id: toolsId, open, set: setAsked }} /> : null}
      {open ? (
        <MapTools id={toolsId} gm={gm} secrets={secrets} secretsId={secretsId} whole={whole} />
      ) : null}
      <ViewTools {...props} />
      {gm.isGm && !open ? (
        <button
          type="button"
          class="icon-button with-text table-board-more"
          aria-expanded={more}
          onClick={() => setMore(!more)}
        >
          {more ? 'Menos' : 'Más…'}
        </button>
      ) : null}
    </div>
  );
}
