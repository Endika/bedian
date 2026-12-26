import type { TableEvents, TableLink, TableNotice } from '../../application/table/TableEvents';

export type ChangePayload = { new: Record<string, unknown> };

type ChangeFilter = {
  event: 'INSERT' | 'UPDATE';
  schema: 'public';
  table: 'table_notices';
  filter: string;
};

export type TableChannel = {
  on(
    type: 'postgres_changes',
    filter: ChangeFilter,
    callback: (payload: ChangePayload) => void,
  ): unknown;
  subscribe(onStatus: (status: string) => void): unknown;
};

export type TableChannelOptions = { config: { postgres_changes_options: { wait: boolean } } };

export type SupabaseTableApi = {
  channel(topic: string, options: TableChannelOptions): TableChannel;
  removeChannel(channel: TableChannel): unknown;
};

/** A kind this version does not know says nothing. */
function noticeOf({ new: row }: ChangePayload): TableNotice | null {
  switch (row.kind) {
    case 'board':
      return typeof row.subject === 'string' && typeof row.version === 'number'
        ? { kind: 'board', boardId: row.subject, version: row.version }
        : { kind: 'boards' };
    case 'boards':
    case 'rolls':
    case 'seats':
    case 'events':
    case 'turn':
    case 'combat':
    case 'sessions':
    case 'days':
      return { kind: row.kind };
  }
  return null;
}

type Listener = {
  notice(notice: TableNotice): void;
  link: ((link: TableLink) => void) | undefined;
};

type Hub = { channel: TableChannel; listeners: Set<Listener>; link: TableLink };

/** One channel per table, shared; live only while subscribed (the client resubscribes by itself). */
export function createSupabaseTableEvents(api: SupabaseTableApi): TableEvents {
  const hubs = new Map<string, Hub>();
  // A closing channel is still found by its topic and a new one with that topic never subscribes, so each opening has its own.
  let openings = 0;

  const open = (campaignId: string): Hub => {
    openings += 1;
    // Without waiting, an unpublished table would join and look live.
    const channel = api.channel(`table:${campaignId}:${openings}`, {
      config: { postgres_changes_options: { wait: true } },
    });
    const hub: Hub = { channel, listeners: new Set(), link: 'down' };
    // Only the notices table is published, as game rows would carry the map or text to everyone.
    // A delete is broadcast to all with no policy or filter, so only inserts and updates are listened to.
    for (const event of ['INSERT', 'UPDATE'] as const) {
      channel.on(
        'postgres_changes',
        { event, schema: 'public', table: 'table_notices', filter: `campaign_id=eq.${campaignId}` },
        (payload) => {
          const heard = noticeOf(payload);
          if (heard) for (const listener of hub.listeners) listener.notice(heard);
        },
      );
    }
    channel.subscribe((status) => {
      hub.link = status === 'SUBSCRIBED' ? 'live' : 'down';
      for (const listener of hub.listeners) listener.link?.(hub.link);
    });
    return hub;
  };

  return {
    watch(campaignId, onNotice, onLink) {
      const hub = hubs.get(campaignId) ?? open(campaignId);
      hubs.set(campaignId, hub);
      const listener: Listener = { notice: onNotice, link: onLink };
      hub.listeners.add(listener);
      onLink?.(hub.link);
      return () => {
        if (!hub.listeners.delete(listener) || hub.listeners.size > 0) return;
        hubs.delete(campaignId);
        api.removeChannel(hub.channel);
      };
    },
  };
}
