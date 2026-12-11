import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { EditorIcon } from './icons';

type Props = {
  id: string;
  title: string;
  class?: string;
  onClose(): void;
  children: ComponentChildren;
};

/**
 * A panel that floats over the plan, as a non-modal dialog: it takes the focus when it opens, and
 * Escape or Cerrar close it. The button that opened it gets the focus back from its owner. Its head
 * stays put and its body scrolls when the plan is short.
 */
export function FloatingPanel({ id, title, class: extra, onClose, children }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section
      id={id}
      class={extra ? `floating-panel ${extra}` : 'floating-panel'}
      role="dialog"
      aria-labelledby={`${id}-title`}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        event.preventDefault();
        onClose();
      }}
    >
      <div class="floating-panel-head">
        <h2 id={`${id}-title`} ref={heading} tabIndex={-1}>
          {title}
        </h2>
        <button type="button" class="icon-button" aria-label="Cerrar" onClick={onClose}>
          <EditorIcon name="close" size={20} />
        </button>
      </div>
      <div class="floating-panel-body">{children}</div>
    </section>
  );
}
