import { monsterListing } from '../../../application/compendium/listings';
import { useLoad } from '../../pages/compendium/useLoad';
import { useServices } from '../../services/ServicesProvider';
import type { Bestiary } from './LinkFields';

/** The creatures of the compendium, to pick the foes of an encounter. */
export function useBestiary(): Bestiary {
  const { compendium } = useServices();
  const { state, retry } = useLoad(
    async () => monsterListing(await compendium.monsters()).entries,
    [compendium],
  );
  if (state.status === 'ready') return { status: 'ready', monsters: state.data };
  return state.status === 'failed' ? { status: 'failed', retry } : { status: 'loading' };
}
