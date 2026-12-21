import type { AppRoute } from '../routes';
import { EffectsDevPanel } from './EffectsDevPanel';

/** The page that plays every combat effect with its sound: it is never in `routes`. */
export const effectsDevRoute: AppRoute = {
  path: '/dev/efectos',
  title: 'Efectos de combate',
  component: EffectsDevPanel,
  inNav: false,
};
