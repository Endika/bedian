import type { RestReader } from '../../src/infrastructure/supabase/serverSceneSource';

/** What a scene reads of the days of a table: the day it is on and who is in the short rest that is open. */
export function createFakeRests(day = 4, window: readonly string[] = []) {
  const asked: { method: 'day' | 'window'; campaignId: string }[] = [];
  const reader: RestReader = {
    async day(campaignId) {
      asked.push({ method: 'day', campaignId });
      return day;
    },
    async window(campaignId) {
      asked.push({ method: 'window', campaignId });
      return window;
    },
  };
  return { ...reader, asked };
}
