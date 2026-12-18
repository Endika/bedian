import { propIconPath } from '../../content/props';

/** The drawing of a prop in the ink of the text around it. */
export function PropIcon({ icon }: { icon: string }) {
  return (
    <svg class="prop-icon" viewBox="0 0 512 512" aria-hidden="true" focusable="false">
      <path d={propIconPath(icon) as string} fill="currentColor" />
    </svg>
  );
}
