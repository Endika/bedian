import type { GmMode } from '../../domain/campaign/tableSettings';

/** An AI runs or advises it, and it has days to rest in. */
export const mayAskForRest = (table: { quick: boolean; gmMode: GmMode | null }): boolean =>
  !table.quick && (table.gmMode === 'ia' || table.gmMode === 'copiloto');
