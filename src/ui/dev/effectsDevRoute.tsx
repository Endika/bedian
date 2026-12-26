import type { AppRoute } from '../routes';
import { EffectsDevPanel } from './EffectsDevPanel';

/** Never in `routes`. */
export const effectsDevRoute: AppRoute = {
  path: '/dev/efectos',
  title: 'Efectos de combate',
  component: EffectsDevPanel,
  inNav: false,
};
