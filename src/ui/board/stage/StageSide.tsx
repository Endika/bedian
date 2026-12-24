import type { ViewpointOption } from '../../../application/board/table/viewpoints';
import type { BoardToken } from '../../../domain/board/BoardToken';
import { opensWide } from '../opensWide';
import { PiecesPanel } from '../PiecesPanel';
import { SecretsPanel } from '../SecretsPanel';
import type { GmTools } from '../useGmTools';
import type { useSecrets } from '../useSecrets';
import type { SidePanel } from './BoardToolbar';

type Props = {
  campaignId: string;
  tokens: readonly BoardToken[];
  gm: GmTools;
  pieces: SidePanel;
  secrets: ReturnType<typeof useSecrets>;
  secretsId: string;
  options: readonly ViewpointOption[];
  viewer: string;
  /** Brings a secret into view, by its cells. */
  onLookAt(cells: readonly number[]): void;
};

/** The panels of the game master beside the board: the pieces to put on it and what it hides. */
export function StageSide({
  campaignId,
  tokens,
  gm,
  pieces,
  secrets,
  secretsId,
  options,
  viewer,
  onLookAt,
}: Props) {
  return (
    <div class="table-board-side">
      {pieces.open ? (
        <PiecesPanel
          id={pieces.id}
          pending={gm.pending}
          campaignId={campaignId}
          tokens={tokens}
          onPlace={(piece) => {
            gm.placing.begin(piece);
            if (!opensWide()) pieces.set(false);
          }}
          onDragStart={gm.placing.dragging.start}
          onDragEnd={gm.placing.dragging.end}
          onClose={() => pieces.set(false)}
        />
      ) : null}
      {secrets.panelOpen ? (
        <SecretsPanel
          id={secretsId}
          rows={secrets.rows}
          numbers={secrets.numbers}
          viewerLabel={(options.find(({ value }) => value === viewer) as ViewpointOption).label}
          chosen={secrets.chosenId}
          onChoose={(row) => {
            secrets.choose(secrets.chosenId === row.id ? null : row.id);
            onLookAt(row.cells);
          }}
          busy={secrets.busy}
          problem={secrets.problem}
          onAct={(row, action) => secrets.act(row.id, action)}
          onReveal={(row) => gm.show(row.reveal as string)}
          onClose={secrets.togglePanel}
        />
      ) : null}
    </div>
  );
}
