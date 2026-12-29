import { useId, useMemo, useState } from 'preact/hooks';
import type { ViewAnswer } from '../../application/board/BoardGateway';
import { fitView } from '../../application/board/editor/viewport';
import { buildScene } from '../../application/board/table/boardScene';
import { FIRST_VIEW, MapCanvas } from '../maps/MapCanvas';
import '../maps/maps.css';

const NO_INSET = { top: 0, right: 0, bottom: 0, left: 0 };

/** The board as that person had it, without the picture behind it, which belongs to them. */
export function SeenBoard({ view }: { view: ViewAnswer }) {
  const id = useId();
  const [seen, setSeen] = useState(FIRST_VIEW);
  const { map, fog, summary } = useMemo(() => buildScene(view, 'enviado', ''), [view]);
  return (
    <div class="opinion-board">
      <MapCanvas
        viewOnly
        whole={false}
        map={map}
        background={null}
        fog={fog}
        view={seen}
        onView={setSeen}
        onScreen={() => {}}
        fitInset={() => NO_INSET}
        startView={(size) => fitView(map, size)}
        label="El tablero que tenía en pantalla"
        describedBy={id}
      />
      <p id={id} class="visually-hidden">
        {summary}
      </p>
    </div>
  );
}
