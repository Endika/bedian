type Props = { canUndo: boolean; canRedo: boolean; onUndo(): void; onRedo(): void };

/** Disabled with `aria-disabled`, not `disabled`, so that the button keeps the focus when it runs out of steps. */
export function HistoryBar({ canUndo, canRedo, onUndo, onRedo }: Props) {
  return (
    <fieldset class="history-bar">
      <legend class="visually-hidden">Historial</legend>
      <button
        type="button"
        class="tool tool-big"
        aria-disabled={canUndo ? undefined : 'true'}
        aria-keyshortcuts="Control+Z"
        onClick={() => canUndo && onUndo()}
      >
        Deshacer
      </button>
      <button
        type="button"
        class="tool tool-big"
        aria-disabled={canRedo ? undefined : 'true'}
        aria-keyshortcuts="Control+Y Control+Shift+Z"
        onClick={() => canRedo && onRedo()}
      >
        Rehacer
      </button>
    </fieldset>
  );
}
