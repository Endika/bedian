import type { ComponentProps } from 'preact';
import { EditorIcon } from '../../maps/icons';

type Props = {
  icon: ComponentProps<typeof EditorIcon>['name'];
  /** What it is called, when the icon goes alone or the text is short for it. */
  label?: string;
  text?: string;
  tip?: string;
  /** It cannot be used now; it still says why. */
  off?: boolean;
  /** For the ones that stay on. */
  pressed?: boolean;
  /** For the ones that open something: whether it is open, and its id. */
  opens?: { id: string; open: boolean };
  class?: string;
  onClick(): void;
};

export function ToolButton({
  icon,
  label,
  text,
  tip,
  off = false,
  pressed,
  opens,
  class: extra = '',
  onClick,
}: Props) {
  return (
    <button
      type="button"
      class={`icon-button${text ? ' with-text' : ''}${extra && ` ${extra}`}`}
      aria-label={label}
      aria-pressed={pressed}
      aria-expanded={opens?.open}
      aria-controls={opens?.id}
      aria-disabled={off ? 'true' : undefined}
      data-tip={tip}
      onClick={onClick}
    >
      <EditorIcon name={icon} />
      {text && label ? <span aria-hidden="true">{text}</span> : text}
    </button>
  );
}
