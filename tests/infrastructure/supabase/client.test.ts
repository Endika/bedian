import { afterEach, expect, test, vi } from 'vitest';
import { EVENT_COLUMNS } from '../../../src/application/gamelog/GameEvent';
import { SESSION_COLUMNS } from '../../../src/application/table/sessions';
import { TURN_COLUMNS } from '../../../src/application/table/TurnState';
import { createSupabaseApis } from '../../../src/infrastructure/supabase/client';

type Request = { url: string; method: string; body: string | null };

function stubFetch(): Request[] {
  const requests: Request[] = [];
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    requests.push({ url: request.url, method: request.method, body: await request.text() });
    return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } });
  });
  return requests;
}

afterEach(() => vi.unstubAllGlobals());

const unwatched = (send: typeof fetch) => send;

const URL_BASE = 'http://localhost:54321';

test('the account api updates profiles and calls the delete-account route', async () => {
  const requests = stubFetch();
  const { account } = createSupabaseApis(URL_BASE, 'anon-key', unwatched);
  await account.from('profiles').update({ display_name: 'Ana' }).eq('id', 'u1');
  await account.functions.invoke('assets/delete-account', { body: {} });
  expect(requests.map((r) => [r.method, r.url])).toStrictEqual([
    ['PATCH', `${URL_BASE}/rest/v1/profiles?id=eq.u1`],
    ['POST', `${URL_BASE}/functions/v1/assets/delete-account`],
  ]);
});

test('the characters api reads, writes and deletes through the rest endpoint', async () => {
  const requests = stubFetch();
  const { characters } = createSupabaseApis(URL_BASE, 'anon-key', unwatched);
  await characters
    .from('characters')
    .select('id, profile_id, schema_version, data, created_at, updated_at, portrait_asset_id')
    .eq('id', 'c1')
    .maybeSingle();
  await characters.from('characters').delete().eq('id', 'c1').select('id');
  expect(requests.map((r) => [r.method, r.url])).toStrictEqual([
    [
      'GET',
      `${URL_BASE}/rest/v1/characters?select=id%2Cprofile_id%2Cschema_version%2Cdata%2Ccreated_at%2Cupdated_at%2Cportrait_asset_id&id=eq.c1`,
    ],
    ['DELETE', `${URL_BASE}/rest/v1/characters?id=eq.c1&select=id`],
  ]);
});

test('the maps api reads and deletes through the rest endpoint', async () => {
  const requests = stubFetch();
  const { maps } = createSupabaseApis(URL_BASE, 'anon-key', unwatched);
  await maps
    .from('maps')
    .select('id, name, schema_version, data, background_asset_id, created_at, updated_at')
    .eq('id', 'm1')
    .maybeSingle();
  await maps.from('maps').delete().eq('id', 'm1').select('id');
  expect(requests.map((r) => [r.method, r.url])).toStrictEqual([
    [
      'GET',
      `${URL_BASE}/rest/v1/maps?select=id%2Cname%2Cschema_version%2Cdata%2Cbackground_asset_id%2Ccreated_at%2Cupdated_at&id=eq.m1`,
    ],
    ['DELETE', `${URL_BASE}/rest/v1/maps?id=eq.m1&select=id`],
  ]);
});

test('the gm api invokes the gm function', async () => {
  const requests = stubFetch();
  const { gm } = createSupabaseApis(URL_BASE, 'anon-key', unwatched);
  await gm.functions.invoke('gm', { body: { campaignId: 'c' } });
  expect(requests[0]?.url).toBe(`${URL_BASE}/functions/v1/gm`);
});

test('the turn api reads the table, calls the database and invokes the gm function', async () => {
  const requests = stubFetch();
  const { turn } = createSupabaseApis(URL_BASE, 'anon-key', unwatched);
  await turn.from('turn_states').select(TURN_COLUMNS).eq('campaign_id', 'c').maybeSingle();
  await turn.rpc('retry_turn', { p_campaign: 'c' });
  await turn.functions.invoke('gm', { body: {} });
  expect(requests.map((r) => r.url)).toStrictEqual([
    `${URL_BASE}/rest/v1/turn_states?select=${encodeURIComponent(TURN_COLUMNS.replaceAll(' ', ''))}&campaign_id=eq.c`,
    `${URL_BASE}/rest/v1/rpc/retry_turn`,
    `${URL_BASE}/functions/v1/gm`,
  ]);
});

test('the rest api invokes its function', async () => {
  const requests = stubFetch();
  const { rest } = createSupabaseApis(URL_BASE, 'anon-key', unwatched);
  await rest.functions.invoke('rest/view', { body: {} });
  expect(requests.map((r) => r.url)).toStrictEqual([`${URL_BASE}/functions/v1/rest/view`]);
});

test('the sessions api reads the granted columns of the table, calls its functions and invokes gm', async () => {
  const requests = stubFetch();
  const { sessions } = createSupabaseApis(URL_BASE, 'anon-key', unwatched);
  await sessions
    .from('game_sessions')
    .select(SESSION_COLUMNS)
    .eq('campaign_id', 'c')
    .order('number', { ascending: true });
  await sessions.rpc('session_start', { p_campaign: 'c' });
  await sessions.rpc('session_end', { p_campaign: 'c' });
  await sessions.rpc('game_session_gm_summary', { p_campaign: 'c', p_number: 1 });
  await sessions.rpc('session_summary_edit', {
    p_campaign: 'c',
    p_number: 1,
    p_summary: 'a',
    p_summary_gm: 'b',
  });
  await sessions.functions.invoke('gm', { body: {} });
  expect(requests.map((r) => [r.method, r.url])).toStrictEqual([
    [
      'GET',
      `${URL_BASE}/rest/v1/game_sessions?select=${encodeURIComponent(SESSION_COLUMNS.replaceAll(' ', ''))}&campaign_id=eq.c&order=number.asc`,
    ],
    ['POST', `${URL_BASE}/rest/v1/rpc/session_start`],
    ['POST', `${URL_BASE}/rest/v1/rpc/session_end`],
    ['POST', `${URL_BASE}/rest/v1/rpc/game_session_gm_summary`],
    ['POST', `${URL_BASE}/rest/v1/rpc/session_summary_edit`],
    ['POST', `${URL_BASE}/functions/v1/gm`],
  ]);
});

test('the copilot, companions and assets apis invoke their functions', async () => {
  const requests = stubFetch();
  const { copilot, companions, assets } = createSupabaseApis(URL_BASE, 'anon-key', unwatched);
  await copilot.functions.invoke('gm', { body: {} });
  await companions.functions.invoke('gm', { body: {} });
  await assets.functions.invoke('assets/sign', { body: {} });
  expect(requests.map((r) => r.url)).toStrictEqual([
    `${URL_BASE}/functions/v1/gm`,
    `${URL_BASE}/functions/v1/gm`,
    `${URL_BASE}/functions/v1/assets/sign`,
  ]);
});

test('the game log api reads the record, calls the table function and exports through rpc', async () => {
  const requests = stubFetch();
  const { gameLog } = createSupabaseApis(URL_BASE, 'anon-key', unwatched);
  await gameLog
    .from('game_events')
    .select(EVENT_COLUMNS)
    .eq('campaign_id', 'c1')
    .order('seq', { ascending: false })
    .limit(1);
  await gameLog.rpc('export_game_events');
  await gameLog.rpc('export_game_sessions');
  await gameLog.rpc('export_character_wear');
  await gameLog.functions.invoke('table', { body: {} });
  expect(requests.map((r) => [r.method, r.url])).toStrictEqual([
    [
      'GET',
      `${URL_BASE}/rest/v1/game_events?select=${encodeURIComponent(EVENT_COLUMNS).replaceAll('%20', '')}&campaign_id=eq.c1&order=seq.desc&limit=1`,
    ],
    ['POST', `${URL_BASE}/rest/v1/rpc/export_game_events`],
    ['POST', `${URL_BASE}/rest/v1/rpc/export_game_sessions`],
    ['POST', `${URL_BASE}/rest/v1/rpc/export_character_wear`],
    ['POST', `${URL_BASE}/functions/v1/table`],
  ]);
});

test('the table events api opens a realtime channel for a topic and closes it', async () => {
  stubFetch();
  const { tableEvents } = createSupabaseApis(URL_BASE, 'anon-key', unwatched);
  const channel = tableEvents.channel('table:c1', {
    config: { postgres_changes_options: { wait: true } },
  });
  const joined = (
    channel as unknown as { params: { config: { postgres_changes_options: unknown } } }
  ).params.config.postgres_changes_options;
  expect(joined).toStrictEqual({ wait: true });
  expect(
    channel.on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'table_notices', filter: 'campaign_id=eq.c1' },
      () => {},
    ),
  ).toBeDefined();
  await expect(Promise.resolve(tableEvents.removeChannel(channel))).resolves.toBeDefined();
});

test('the homebrew api reads its tables and calls its functions', async () => {
  const requests = stubFetch();
  const { homebrew } = createSupabaseApis(URL_BASE, 'anon-key', unwatched);
  await homebrew
    .from('homebrew_rulings')
    .select('character_id, item_id, content, verdict')
    .eq('campaign_id', 'c1');
  await homebrew.rpc('homebrew_rule', {
    p_campaign: 'c1',
    p_character: 'k1',
    p_item: 'h1',
    p_content: 'x',
    p_verdict: 'accepted',
  });
  expect(requests.map((r) => [r.method, r.url])).toStrictEqual([
    [
      'GET',
      `${URL_BASE}/rest/v1/homebrew_rulings?select=character_id%2Citem_id%2Ccontent%2Cverdict&campaign_id=eq.c1`,
    ],
    ['POST', `${URL_BASE}/rest/v1/rpc/homebrew_rule`],
  ]);
});

test('the ending api calls its functions of the database', async () => {
  const requests = stubFetch();
  const { ending } = createSupabaseApis(URL_BASE, 'anon-key', unwatched);
  await ending.rpc('campaign_ending', { p_campaign: 'c1' });
  expect(requests.map((r) => [r.method, r.url])).toStrictEqual([
    ['POST', `${URL_BASE}/rest/v1/rpc/campaign_ending`],
  ]);
});

test('the towns api reads its table', async () => {
  const requests = stubFetch();
  const { towns } = createSupabaseApis(URL_BASE, 'anon-key', unwatched);
  await towns.from('place_townsfolk').select('data').eq('campaign_id', 'c1');
  expect(requests.map((r) => [r.method, r.url])).toStrictEqual([
    ['GET', `${URL_BASE}/rest/v1/place_townsfolk?select=data&campaign_id=eq.c1`],
  ]);
});

test('the towns api asks the database for the people of a board', async () => {
  const requests = stubFetch();
  const { towns } = createSupabaseApis(URL_BASE, 'anon-key', unwatched);
  await towns.rpc('board_town', { p_board: 'b1' });
  expect(requests.map((r) => [r.method, r.url])).toStrictEqual([
    ['POST', `${URL_BASE}/rest/v1/rpc/board_town`],
  ]);
});

test('the feedback api calls its functions and reads its table', async () => {
  const requests = stubFetch();
  const { feedback } = createSupabaseApis(URL_BASE, 'anon-key', unwatched);
  await feedback.rpc('reads_feedback');
  await feedback
    .from('feedback')
    .select('id, kind, message, created_at, settled_at, moment')
    .order('created_at', { ascending: false })
    .limit(1);
  expect(requests.map((r) => [r.method, r.url])).toStrictEqual([
    ['POST', `${URL_BASE}/rest/v1/rpc/reads_feedback`],
    [
      'GET',
      `${URL_BASE}/rest/v1/feedback?select=id%2Ckind%2Cmessage%2Ccreated_at%2Csettled_at%2Cmoment&order=created_at.desc&limit=1`,
    ],
  ]);
});

test('every call goes through who watches', async () => {
  stubFetch();
  const seen: string[] = [];
  const { gm } = createSupabaseApis(URL_BASE, 'anon-key', (send) => async (input, init) => {
    seen.push(String(input));
    return send(input, init);
  });
  await gm.functions.invoke('gm', { body: {} });
  expect(seen).toStrictEqual([`${URL_BASE}/functions/v1/gm`]);
});
