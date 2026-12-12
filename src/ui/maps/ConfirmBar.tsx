import { useEffect, useRef } from 'preact/hooks';

type Props = {
  question: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm(): void;
  onCancel(): void;
};

/** A question that must be answered before something that cannot be undone; the answer that keeps things as they are has the focus. */
export function ConfirmBar({
  question,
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
      <button type="button" class="tool" ref={cancel} onClick={onCancel}>
        {cancelLabel}
      </button>
      <button type="button" class="tool tool-danger" onClick={onConfirm}>
        {confirmLabel}
      </button>
    </div>
  );
}
