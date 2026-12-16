import type { TableEvents, TableNotice } from '../../src/application/table/TableEvents';

export type FakeTableEvents = TableEvents & {
  /** Tells everyone watching the table, as the database would after a change. */
  emit(campaignId: string, notice: TableNotice): void;
  /** How many are watching the table now. */
  watching(campaignId: string): number;
};

export function createFakeTableEvents(): FakeTableEvents {
  const watchers = new Map<string, Set<(notice: TableNotice) => void>>();
  return {
    watch(campaignId, onNotice) {
      const set = watchers.get(campaignId) ?? new Set();
      watchers.set(campaignId, set);
      set.add(onNotice);
      return () => {
        set.delete(onNotice);
      };
    },
    emit(campaignId, notice) {
      for (const onNotice of [...(watchers.get(campaignId) ?? [])]) onNotice(notice);
    },
    watching: (campaignId) => watchers.get(campaignId)?.size ?? 0,
  };
}
