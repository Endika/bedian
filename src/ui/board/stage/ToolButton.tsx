import type { ComponentProps } from 'preact';
import { EditorIcon } from '../../maps/icons';

type Props = {
  icon: ComponentProps<typeof EditorIcon>['name'];
  /** Needed when the icon goes alone or the text is too short. */
  label?: string;
  text?: string;
  tip?: string;
  /** A button that is off still says why. */
  off?: boolean;
  /** For buttons that stay on. */
  pressed?: boolean;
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
