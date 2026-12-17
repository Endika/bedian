import type { TableEvents, TableLink, TableNotice } from '../../src/application/table/TableEvents';

export type FakeTableEvents = TableEvents & {
  /** Tells everyone watching the table, as the database would after a change. */
  emit(campaignId: string, notice: TableNotice): void;
  /** The connection of the table is lost or comes back; it is down until a test says otherwise. */
  setLink(campaignId: string, link: TableLink): void;
  /** How many are watching the table now. */
  watching(campaignId: string): number;
};

type Watcher = {
  onNotice(notice: TableNotice): void;
  onLink: ((link: TableLink) => void) | undefined;
};

export function createFakeTableEvents(): FakeTableEvents {
  const watchers = new Map<string, Set<Watcher>>();
  const links = new Map<string, TableLink>();
  return {
    watch(campaignId, onNotice, onLink) {
      const set = watchers.get(campaignId) ?? new Set();
      watchers.set(campaignId, set);
      const watcher = { onNotice, onLink };
      set.add(watcher);
      onLink?.(links.get(campaignId) ?? 'down');
      return () => {
        set.delete(watcher);
      };
    },
    emit(campaignId, notice) {
      for (const watcher of [...(watchers.get(campaignId) ?? [])]) watcher.onNotice(notice);
    },
    setLink(campaignId, link) {
      links.set(campaignId, link);
      for (const watcher of [...(watchers.get(campaignId) ?? [])]) watcher.onLink?.(link);
    },
    watching: (campaignId) => watchers.get(campaignId)?.size ?? 0,
  };
}
