import type { FunctionComponent } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { Selection } from '../../../application/board/editor/entities';
import { removeSelection } from '../../../application/board/editor/tools';
import type { GridMap } from '../../../domain/board/GridMap';
import { ConfirmBar } from '../ConfirmBar';
import { LightForm } from './LightForm';
import { PropForm } from './PropForm';
import { TokenForm } from './TokenForm';
import type { FormProps } from './useEdits';
import { ZoneForm } from './ZoneForm';

type Props = {
  map: GridMap;
  selection: Selection | null;
  onApply(map: GridMap): void;
  onClose(): void;
};

type Kind = { title: string; question: string; Form: FunctionComponent<FormProps> };

const KINDS: Record<Selection['type'], Kind> = {
  zone: { title: 'Zona', question: '¿Borrar esta zona? Se puede deshacer.', Form: ZoneForm },
  light: { title: 'Luz', question: '¿Borrar esta luz? Se puede deshacer.', Form: LightForm },
  token: { title: 'Ficha', question: '¿Borrar esta ficha? Se puede deshacer.', Form: TokenForm },
  prop: { title: 'Objeto', question: '¿Borrar este objeto? Se puede deshacer.', Form: PropForm },
};

/** What is selected, with its fields and the way to delete it, which asks first. */
function Selected({
  map,
  selection,
  folded,
  onFold,
  onApply,
  onClose,
}: Omit<Props, 'selection'> & { selection: Selection; folded: boolean; onFold(): void }) {
  const [confirming, setConfirming] = useState(false);
  const { title, question, Form } = KINDS[selection.type];
  return (
    <>
      <div class="inspector-head">
        <h2 tabIndex={-1}>{title}</h2>
        <button type="button" class="tool inspector-fold" aria-expanded={!folded} onClick={onFold}>
          {folded ? 'Desplegar' : 'Plegar'}
        </button>
        <button type="button" class="tool" onClick={onClose}>
          Cerrar
        </button>
      </div>
      <div class="inspector-body">
        <Form map={map} id={selection.id} onApply={onApply} />
      </div>
      {confirming ? (
        <ConfirmBar
          question={question}
          confirmLabel="Sí, borrar"
          onConfirm={() => {
            onApply(removeSelection(map, selection));
            onClose();
          }}
          onCancel={() => setConfirming(false)}
        />
      ) : (
        <button type="button" class="tool tool-danger" onClick={() => setConfirming(true)}>
          Borrar
        </button>
      )}
    </>
  );
}

/**
 * The panel of what is selected: a column beside the map on wide screens and a sheet over its bottom
 * edge on small ones.
 */
export function Inspector({ map, selection, onApply, onClose }: Props) {
  const [folded, setFolded] = useState(false);
  const picked = selection ? `${selection.type}:${selection.id}` : null;
  useEffect(() => setFolded(false), [picked]);
  return (
    <aside
      class="inspector"
      aria-label="Inspector"
      data-empty={selection ? undefined : 'true'}
      data-folded={folded ? 'true' : undefined}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && selection && !event.defaultPrevented) {
          event.preventDefault();
          onClose();
        }
      }}
    >
      {selection ? (
        <Selected
          key={picked}
          map={map}
          selection={selection}
          folded={folded}
          onFold={() => setFolded(!folded)}
          onApply={onApply}
          onClose={onClose}
        />
      ) : (
        <p class="tool-hint">
          Elige una zona, una luz, una ficha o un objeto en el plano para editarlo aquí.
        </p>
      )}
    </aside>
  );
}
