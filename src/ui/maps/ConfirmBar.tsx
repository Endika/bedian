import { useEffect, useRef } from 'preact/hooks';

type Props = {
  question: string;
  note?: string | null;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm(): void;
  onCancel(): void;
};

/** The answer that keeps things as they are has the focus. */
export function ConfirmBar({
  question,
  note = null,
  confirmLabel,
  cancelLabel = 'Cancelar',
  onConfirm,
  onCancel,
}: Props) {
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => (cancel.current as HTMLButtonElement).focus(), []);
  return (
    <div class="confirm-bar" role="alertdialog" aria-label={question}>
      <p>{question}</p>
      {note === null ? null : <p role="status">{note}</p>}
      <button type="button" class="tool" ref={cancel} onClick={onCancel}>
        {cancelLabel}
      </button>
      <button type="button" class="tool tool-danger" onClick={onConfirm}>
        {confirmLabel}
      </button>
    </div>
  );
}
