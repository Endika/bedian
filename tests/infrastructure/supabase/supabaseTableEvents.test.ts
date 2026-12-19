import { describe, expect, test, vi } from 'vitest';
import type { TableNotice } from '../../../src/application/table/TableEvents';
import {
  type ChangePayload,
  createSupabaseTableEvents,
  type SupabaseTableApi,
  type TableChannel,
} from '../../../src/infrastructure/supabase/supabaseTableEvents';

type Registered = {
  filter: { event: string; schema: string; table: string; filter?: string };
  callback: (payload: ChangePayload) => void;
};

type Entry = {
  topic: string;
  options: unknown;
  registered: Registered[];
  subscribed: number;
  closing: boolean;
  channel: TableChannel;
  status(status: string): void;
};

/** Like the real client: a topic that is being closed hands back the channel that is closing, which never subscribes again. */
function fakeApi() {
  const channels: Entry[] = [];
  const removed: unknown[] = [];
  const api: SupabaseTableApi = {
    channel(topic, options) {
      const closing = channels.find((one) => one.topic === topic && one.closing);
      if (closing) return closing.channel;
      let onStatus: (status: string) => void = () => {};
      const entry: Entry = {
        topic,
        options,
        registered: [],
        subscribed: 0,
        closing: false,
        status: (status) => onStatus(status),
        channel: {
          on(type, filter, callback) {
            expect(type).toBe('postgres_changes');
            entry.registered.push({ filter, callback });
            return entry.channel;
          },
          subscribe(callback) {
            if (entry.closing) return entry.channel;
            entry.subscribed += 1;
            onStatus = callback;
            return entry.channel;
          },
        },
      };
      channels.push(entry);
      return entry.channel;
    },
    removeChannel(channel) {
      const entry = channels.find((one) => one.channel === channel);
      if (entry) entry.closing = true;
      removed.push(channel);
    },
  };
  return { api, channels, removed };
}

const CAMPAIGN = 'c1';

function heardFrom(row: Record<string, unknown>): TableNotice[] {
  const { api, channels } = fakeApi();
  const heard: TableNotice[] = [];
  createSupabaseTableEvents(api).watch(CAMPAIGN, (notice) => heard.push(notice));
  channels[0]?.registered[0]?.callback({ new: row });
  return heard;
}

describe('the channel of a table', () => {
  test('listens to the inserts and updates of the notices of its campaign, and not to deletes, which reach everyone', () => {
    const { api, channels } = fakeApi();
    createSupabaseTableEvents(api).watch(CAMPAIGN, () => {});
    expect(channels).toHaveLength(1);
    expect(channels[0]?.topic).toBe('table:c1:1');
    expect(channels[0]?.subscribed).toBe(1);
    expect(channels[0]?.registered.map((one) => one.filter)).toStrictEqual([
      { event: 'INSERT', schema: 'public', table: 'table_notices', filter: 'campaign_id=eq.c1' },
      { event: 'UPDATE', schema: 'public', table: 'table_notices', filter: 'campaign_id=eq.c1' },
    ]);
  });

  test('joins waiting for the table of notices to be confirmed, so one that is not published is an error and not a false link', () => {
    const { api, channels } = fakeApi();
    createSupabaseTableEvents(api).watch(CAMPAIGN, () => {});
    expect(channels[0]?.options).toStrictEqual({
      config: { postgres_changes_options: { wait: true } },
    });
  });

  test('a table that is left and opened again at once gets a channel that subscribes, not the one that is closing', () => {
    const { api, channels } = fakeApi();
    const events = createSupabaseTableEvents(api);
    events.watch(CAMPAIGN, () => {})();
    const links: string[] = [];
    events.watch(
      CAMPAIGN,
      () => {},
      (link) => links.push(link),
    );
    expect(channels).toHaveLength(2);
    expect(channels[1]?.topic).not.toBe(channels[0]?.topic);
    expect(channels[1]?.subscribed).toBe(1);
    channels[1]?.status('SUBSCRIBED');
    expect(links).toStrictEqual(['down', 'live']);
  });

  test('a channel that fails to join is a link that is down', () => {
    const { api, channels } = fakeApi();
    const links: string[] = [];
    createSupabaseTableEvents(api).watch(
      CAMPAIGN,
      () => {},
      (link) => links.push(link),
    );
    channels[0]?.status('SUBSCRIBED');
    channels[0]?.status('CHANNEL_ERROR');
    expect(links).toStrictEqual(['down', 'live', 'down']);
  });

  test('a board that moved says which one and to what version', () => {
    expect(heardFrom({ kind: 'board', subject: 'b1', version: 7 })).toStrictEqual([
      { kind: 'board', boardId: 'b1', version: 7 },
    ]);
  });

  test('a board without a readable subject or version only says the boards changed', () => {
    expect(heardFrom({ kind: 'board' })).toStrictEqual([{ kind: 'boards' }]);
    expect(heardFrom({ kind: 'board', subject: 'b1' })).toStrictEqual([{ kind: 'boards' }]);
    expect(heardFrom({ kind: 'board', subject: 'b1', version: '7' })).toStrictEqual([
      { kind: 'boards' },
    ]);
    expect(heardFrom({ kind: 'board', version: 7 })).toStrictEqual([{ kind: 'boards' }]);
  });

  test.each(['boards', 'rolls', 'seats', 'events', 'turn', 'combat', 'sessions', 'days'])(
    'a notice of %s is heard as it is',
    (kind) => {
      expect(heardFrom({ kind, subject: CAMPAIGN, version: 3 })).toStrictEqual([{ kind }]);
    },
  );

  test('a kind that is not known, or a row without one, is not heard', () => {
    expect(heardFrom({ kind: 'weather', subject: CAMPAIGN, version: 1 })).toStrictEqual([]);
    expect(heardFrom({})).toStrictEqual([]);
  });

  test('everyone watching the same table shares one channel and hears every notice', () => {
    const { api, channels } = fakeApi();
    const events = createSupabaseTableEvents(api);
    const first: TableNotice[] = [];
    const second: TableNotice[] = [];
    events.watch(CAMPAIGN, (notice) => first.push(notice));
    events.watch(CAMPAIGN, (notice) => second.push(notice));
    expect(channels).toHaveLength(1);
    channels[0]?.registered[1]?.callback({ new: { kind: 'rolls' } });
    expect(first).toStrictEqual([{ kind: 'rolls' }]);
    expect(second).toStrictEqual([{ kind: 'rolls' }]);
  });

  test('two tables have two channels', () => {
    const { api, channels } = fakeApi();
    const events = createSupabaseTableEvents(api);
    events.watch('c1', () => {});
    events.watch('c2', () => {});
    expect(channels.map((one) => one.topic)).toStrictEqual(['table:c1:1', 'table:c2:2']);
  });

  test('the channel is closed when the last one stops watching, and not before', () => {
    const { api, removed } = fakeApi();
    const events = createSupabaseTableEvents(api);
    const stopFirst = events.watch(CAMPAIGN, () => {});
    const stopSecond = events.watch(CAMPAIGN, () => {});
    stopFirst();
    expect(removed).toHaveLength(0);
    stopSecond();
    expect(removed).toHaveLength(1);
  });

  test('stopping twice closes nothing twice, and watching again opens a new channel', () => {
    const { api, channels, removed } = fakeApi();
    const events = createSupabaseTableEvents(api);
    const stop = events.watch(CAMPAIGN, () => {});
    stop();
    stop();
    expect(removed).toHaveLength(1);
    events.watch(CAMPAIGN, () => {});
    expect(channels).toHaveLength(2);
  });

  test('the same function watching twice is two watchers', () => {
    const { api, channels, removed } = fakeApi();
    const events = createSupabaseTableEvents(api);
    const onNotice = vi.fn();
    const stopFirst = events.watch(CAMPAIGN, onNotice);
    events.watch(CAMPAIGN, onNotice);
    stopFirst();
    expect(removed).toHaveLength(0);
    channels[0]?.registered[0]?.callback({ new: { kind: 'rolls' } });
    expect(onNotice).toHaveBeenCalledTimes(1);
  });
});

describe('the link of a table', () => {
  const watched = () => {
    const { api, channels } = fakeApi();
    const links: string[] = [];
    const events = createSupabaseTableEvents(api);
    return { events, channels, links, record: (link: string) => links.push(link) };
  };

  test('is down until the channel subscribes, and says so at once', () => {
    const { events, links, record } = watched();
    events.watch(CAMPAIGN, () => {}, record);
    expect(links).toStrictEqual(['down']);
  });

  test('is live when subscribed and down for any other status, each time it changes', () => {
    const { events, channels, links, record } = watched();
    events.watch(CAMPAIGN, () => {}, record);
    for (const status of ['SUBSCRIBED', 'CHANNEL_ERROR', 'SUBSCRIBED', 'TIMED_OUT', 'CLOSED']) {
      channels[0]?.status(status);
    }
    expect(links).toStrictEqual(['down', 'live', 'down', 'live', 'down', 'down']);
  });

  test('a late watcher is told how it stands now, and every watcher hears the changes', () => {
    const { events, channels, links, record } = watched();
    events.watch(CAMPAIGN, () => {}, record);
    channels[0]?.status('SUBSCRIBED');
    const late: string[] = [];
    events.watch(
      CAMPAIGN,
      () => {},
      (link) => late.push(link),
    );
    channels[0]?.status('CLOSED');
    expect(late).toStrictEqual(['live', 'down']);
    expect(links).toStrictEqual(['down', 'live', 'down']);
  });

  test('one that does not ask for the link is not troubled with it', () => {
    const { events, channels } = watched();
    events.watch(CAMPAIGN, () => {});
    expect(() => channels[0]?.status('SUBSCRIBED')).not.toThrow();
  });
});
