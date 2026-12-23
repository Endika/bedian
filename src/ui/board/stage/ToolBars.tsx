import { AreaBar } from '../AreaBar';
import { EdgesPanel } from '../EdgesPanel';
import { FogPanel } from '../FogPanel';
import { RouteBar } from '../RouteBar';
import type { GmTools } from '../useGmTools';

type LandingProps = { title: string; confirm: string; onConfirm(): void; onCancel(): void };

/** Leaves what is in hand where it is, for whoever does not use the keyboard. */
function LandingBar({ title, confirm, onConfirm, onCancel }: LandingProps) {
  return (
    <fieldset class="table-placing-bar">
      <legend class="visually-hidden">{title}</legend>
      <button type="button" class="button" onClick={onConfirm}>
        {confirm}
      </button>
      <button type="button" class="button button-quiet" onClick={onCancel}>
        Cancelar
      </button>
    </fieldset>
  );
}

/** The options of the tool that is on: what is being placed, the fog, the walls or the tokens being pasted. */
export function ToolPanels({ gm: { placing, fog, edges, group } }: { gm: GmTools }) {
  return (
    <>
      {placing.piece ? (
        <LandingBar
          title={`Colocar la ficha «${placing.piece.piece.label}»`}
          confirm="Colocar aquí"
          onConfirm={placing.confirm}
          onCancel={placing.cancel}
        />
      ) : null}
      {fog.on ? (
        <FogPanel
          mode={fog.mode}
          size={fog.size}
          marked={fog.marked.length}
          onMode={fog.setMode}
          onSize={fog.setSize}
          onApply={fog.apply}
          onClose={fog.toggle}
        />
      ) : null}
      {edges.on ? (
        <EdgesPanel
          tool={edges.tool}
          doorState={edges.doorState}
          marked={edges.run.length}
          canUndo={edges.canUndo}
          onTool={edges.choose}
          onDoorState={edges.setDoorState}
          onApply={edges.apply}
          onUndo={edges.undo}
          onSaveOriginal={edges.saveOriginal}
          onClose={edges.toggle}
        />
      ) : null}
      {group.pasting ? (
        <LandingBar
          title="Pegar las fichas"
          confirm="Pegar aquí"
          onConfirm={group.confirmPasting}
          onCancel={group.cancelPasting}
        />
      ) : null}
    </>
  );
}

/** The route of a patrol or the area of a saving throw, while it is being marked. */
export function MarkingBars({ gm: { route, area } }: { gm: GmTools }) {
  const { marking } = route;
  const { choosing } = area;
  return (
    <>
      {marking ? (
        <RouteBar
          label={marking.token.label}
          count={marking.points.length}
          onDone={marking.save}
          onUndo={marking.removeLast}
          onClear={marking.clear}
          onCancel={marking.cancel}
        />
      ) : null}
      {choosing ? (
        <AreaBar
          label={choosing.label}
          stage={choosing.stage}
          aimed={choosing.aimed}
          covered={choosing.cells.length}
          onConfirm={choosing.confirm}
          onChangeOrigin={choosing.changeOrigin}
          onCancel={choosing.cancel}
        />
      ) : null}
    </>
  );
}
