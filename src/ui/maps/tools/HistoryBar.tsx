import { EditorIcon } from '../icons';

type Props = { canUndo: boolean; canRedo: boolean; onUndo(): void; onRedo(): void };

/** Disabled with `aria-disabled`, not `disabled`, so that the button keeps the focus when it runs out of steps. */
export function HistoryBar({ canUndo, canRedo, onUndo, onRedo }: Props) {
  return (
    <fieldset class="bar-group">
      <legend class="visually-hidden">Historial</legend>
      <button
        type="button"
        class="icon-button"
        aria-label="Deshacer"
        aria-disabled={canUndo ? undefined : 'true'}
        aria-keyshortcuts="Control+Z"
        data-tip="Deshacer · Ctrl+Z"
        onClick={() => canUndo && onUndo()}
      >
        <EditorIcon name="undo" />
      </button>
      <button
        type="button"
        class="icon-button"
        aria-label="Rehacer"
        aria-disabled={canRedo ? undefined : 'true'}
        aria-keyshortcuts="Control+Y Control+Shift+Z"
        data-tip="Rehacer · Ctrl+Y"
        onClick={() => canRedo && onRedo()}
      >
        <EditorIcon name="redo" />
      </button>
    </fieldset>
  );
}
