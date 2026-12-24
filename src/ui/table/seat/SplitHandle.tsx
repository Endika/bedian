import { useRef } from 'preact/hooks';
import { pushedTo, pushOf, SPLIT_LABELS, type Split } from '../../../application/table/split';

type Props = {
  split: Split;
  /** Lines of the chat not yet read, told while the board has all the room. */
  unread: number;
  onSplit(split: Split): void;
};

/** Between the board and the chat of a narrow screen: a tap or a drag gives more room to one of them. */
export function SplitHandle({ split, unread, onSplit }: Props) {
  const waiting = split === 'board' && unread > 0;
  const from = useRef(0);
  const dragged = useRef(false);
  return (
    <button
      type="button"
      class="table-split"
      aria-label={waiting ? `${SPLIT_LABELS[split]}, ${unread} sin leer` : SPLIT_LABELS[split]}
      onPointerDown={(event) => {
        from.current = event.clientY;
        dragged.current = false;
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerUp={(event) => {
        const push = pushOf(event.clientY - from.current);
        if (push === null) return;
        dragged.current = true;
        onSplit(pushedTo(split, push));
      }}
      onClick={() => {
        if (!dragged.current) onSplit(pushedTo(split, 'tap'));
        dragged.current = false;
      }}
    >
      {waiting ? <span class="table-tab-badge">{unread}</span> : null}
    </button>
  );
}
