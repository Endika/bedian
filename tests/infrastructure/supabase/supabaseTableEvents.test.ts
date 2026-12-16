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

function fakeApi() {
  const channels: { topic: string; registered: Registered[]; subscribed: number }[] = [];
  const removed: unknown[] = [];
  const api: SupabaseTableApi = {
    channel(topic) {
      const entry = { topic, registered: [] as Registered[], subscribed: 0 };
      channels.push(entry);
      const channel: TableChannel = {
        on(type, filter, callback) {
          expect(type).toBe('postgres_changes');
          entry.registered.push({ filter, callback });
          return channel;
        },
        subscribe() {
          entry.subscribed += 1;
          return channel;
        },
      };
      return channel;
    },
    removeChannel: (channel) => removed.push(channel),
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
  test('listens only to the notices of its campaign', () => {
    const { api, channels } = fakeApi();
    createSupabaseTableEvents(api).watch(CAMPAIGN, () => {});
    expect(channels).toHaveLength(1);
    expect(channels[0]?.topic).toBe('table:c1');
    expect(channels[0]?.subscribed).toBe(1);
    expect(channels[0]?.registered.map((one) => one.filter)).toStrictEqual([
      { event: '*', schema: 'public', table: 'table_notices', filter: 'campaign_id=eq.c1' },
    ]);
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

  test.each(['boards', 'rolls', 'seats', 'narrations'])(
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
    channels[0]?.registered[0]?.callback({ new: { kind: 'rolls' } });
    expect(first).toStrictEqual([{ kind: 'rolls' }]);
    expect(second).toStrictEqual([{ kind: 'rolls' }]);
  });

  test('two tables have two channels', () => {
    const { api, channels } = fakeApi();
    const events = createSupabaseTableEvents(api);
    events.watch('c1', () => {});
    events.watch('c2', () => {});
    expect(channels.map((one) => one.topic)).toStrictEqual(['table:c1', 'table:c2']);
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
