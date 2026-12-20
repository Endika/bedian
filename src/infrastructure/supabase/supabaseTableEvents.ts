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

/** What a channel is asked to do when it joins. */
export type TableChannelOptions = { config: { postgres_changes_options: { wait: boolean } } };

export type SupabaseTableApi = {
  channel(topic: string, options: TableChannelOptions): TableChannel;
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

/**
 * Listens to the changes of a table in real time. One channel serves every part of the screen that
 * asks for the same table. The link is live only while the channel is subscribed: the client
 * subscribes again by itself after a loss, and says so.
 */
export function createSupabaseTableEvents(api: SupabaseTableApi): TableEvents {
  const hubs = new Map<string, Hub>();
  // A channel that is being closed is still found by its topic, and a new one with the same topic would
  // be handed that one and never subscribe: every opening has a topic of its own.
  let openings = 0;

  const open = (campaignId: string): Hub => {
    openings += 1;
    // Without waiting, a table that is not published would join all the same and look live.
    const channel = api.channel(`table:${campaignId}:${openings}`, {
      config: { postgres_changes_options: { wait: true } },
    });
    const hub: Hub = { channel, listeners: new Set(), link: 'down' };
    // Only the table of notices is published: a row of the game itself would carry the map or the text to everyone.
    // A delete is broadcast to all, with no policy and no filter, so only inserts and updates are listened to.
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
