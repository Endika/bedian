import { propIconUrl } from '../../content/props';

export function PropIcon({ icon }: { icon: string }) {
  return <img class="prop-icon" src={propIconUrl(icon) as string} alt="" />;
}
