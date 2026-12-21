import { propIconUrl } from '../../content/props';

/** The drawing of a prop, as the map shows it. */
export function PropIcon({ icon }: { icon: string }) {
  return <img class="prop-icon" src={propIconUrl(icon) as string} alt="" />;
}
