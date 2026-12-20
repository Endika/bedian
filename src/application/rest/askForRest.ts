import type { GmMode } from '../../domain/campaign/tableSettings';

/** Whether the people of a table may ask for a rest in the chat: an AI runs or advises it, and it has days to rest in. */
export const mayAskForRest = (table: { quick: boolean; gmMode: GmMode | null }): boolean =>
  !table.quick && (table.gmMode === 'ia' || table.gmMode === 'copiloto');
