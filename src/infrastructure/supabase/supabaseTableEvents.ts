import type { TableEvents, TableNotice } from '../../application/table/TableEvents';

export type ChangePayload = { new: Record<string, unknown> };

type ChangeFilter = { event: '*'; schema: 'public'; table: 'table_notices'; filter: string };

export type TableChannel = {
  on(
    type: 'postgres_changes',
    filter: ChangeFilter,
    callback: (payload: ChangePayload) => void,
  ): unknown;
  subscribe(): unknown;
};

export type SupabaseTableApi = {
  channel(topic: string): TableChannel;
  removeChannel(channel: TableChannel): unknown;
};

/** What a row of the table of notices says; a kind this version does not know says nothing. */
function noticeOf({ new: row }: ChangePayload): TableNotice | null {
  switch (row.kind) {
    case 'board':
      return typeof row.subject === 'string' && typeof row.version === 'number'
        ? { kind: 'board', boardId: row.subject, version: row.version }
        : { kind: 'boards' };
    case 'boards':
    case 'rolls':
    case 'seats':
    case 'narrations':
      return { kind: row.kind };
    default:
      return null;
  }
}

type Hub = { channel: TableChannel; listeners: Set<(notice: TableNotice) => void> };

/** Listens to the changes of a table in real time. One channel serves every part of the screen that asks for the same table. */
export function createSupabaseTableEvents(api: SupabaseTableApi): TableEvents {
  const hubs = new Map<string, Hub>();

  const open = (campaignId: string): Hub => {
    const listeners = new Set<(notice: TableNotice) => void>();
    const channel = api.channel(`table:${campaignId}`);
    // Only the table of notices is published: a row of the game itself would carry the map or the text to everyone.
    channel.on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'table_notices',
        filter: `campaign_id=eq.${campaignId}`,
      },
      (payload) => {
        const heard = noticeOf(payload);
        if (heard) for (const listener of listeners) listener(heard);
      },
    );
    channel.subscribe();
    return { channel, listeners };
  };

  return {
    watch(campaignId, onNotice) {
      const hub = hubs.get(campaignId) ?? open(campaignId);
      hubs.set(campaignId, hub);
      const listener = (notice: TableNotice) => onNotice(notice);
      hub.listeners.add(listener);
      return () => {
        if (!hub.listeners.delete(listener) || hub.listeners.size > 0) return;
        hubs.delete(campaignId);
        api.removeChannel(hub.channel);
      };
    },
  };
}
