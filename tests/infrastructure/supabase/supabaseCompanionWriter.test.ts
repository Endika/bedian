import { describe, expect, test } from 'vitest';
import { companionToJson } from '../../../src/application/campaign/companion/companionJson';
import {
  createSupabaseCompanionWriter,
  type SupabaseCompanionApi,
} from '../../../src/infrastructure/supabase/supabaseCompanionWriter';
import { makeCompanion } from '../../application/campaign/companion/companionFixtures';

type Reply = { data?: unknown; error?: unknown } | { throws: unknown };

function fakeApi(reply: Reply) {
  const calls: { name: string; args: unknown }[] = [];
  const api: SupabaseCompanionApi = {
    functions: {
      async invoke(name, options) {
        calls.push({ name, args: options.body });
        if ('throws' in reply) throw reply.throws;
        return { data: reply.data ?? null, error: reply.error ?? null };
      },
    },
    async rpc(name, args) {
      calls.push({ name, args });
      if ('throws' in reply) throw reply.throws;
      return { data: (reply.data ?? null) as string | null, error: reply.error ?? null };
    },
  };
  return { writer: createSupabaseCompanionWriter(api), calls };
}

const httpError = (body: unknown) => ({
  name: 'FunctionsHttpError',
  context: { json: async () => body },
});
const REQUEST = { campaignId: 'c', concept: 'Una clériga.', level: 3 };

describe('draft', () => {
  test('calls gm with the action, the campaign, the concept and the level, and nothing else', async () => {
    const { writer, calls } = fakeApi({ data: { companion: companionToJson(makeCompanion()) } });
    await writer.draft({ ...REQUEST, profileId: 'otro' } as never);
    expect(calls).toStrictEqual([
      {
        name: 'gm',
        args: { action: 'draft-companion', campaignId: 'c', concept: 'Una clériga.', level: 3 },
      },
    ]);
  });

  test('gives the companion the function answered, read through the sheet and the personality', async () => {
    const { writer } = fakeApi({
      data: { companion: JSON.parse(JSON.stringify(companionToJson(makeCompanion()))) },
    });
    expect(await writer.draft(REQUEST)).toStrictEqual({ ok: true, value: makeCompanion() });
  });

  test.each([
    ['an answer without a companion', { data: {} }],
    ['an answer that is nothing', { data: null }],
    ['a companion that is not one', { data: { companion: { character: 1 } } }],
  ])('is unknown for %s', async (_name, reply) => {
    expect(await fakeApi(reply).writer.draft(REQUEST)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });

  test.each([
    'invalid_request',
    'not_found',
    'out_of_budget',
    'unavailable',
    'invalid_reply',
    'timeout',
    'invalid_draft',
  ])('says %s when the function does', async (error) => {
    const { writer } = fakeApi({ error: httpError({ error }) });
    expect(await writer.draft(REQUEST)).toStrictEqual({ ok: false, error });
  });

  test('carries the spend cap that was hit', async () => {
    const { writer } = fakeApi({ error: httpError({ error: 'out_of_budget', scope: 'monthly' }) });
    expect(await writer.draft(REQUEST)).toStrictEqual({
      ok: false,
      error: 'out_of_budget',
      scope: 'monthly',
    });
  });

  test('is unknown for a code that is not one of the writer, and network when the call never got there', async () => {
    expect(
      await fakeApi({ error: httpError({ error: 'human_gm' }) }).writer.draft(REQUEST),
    ).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    expect(await fakeApi({ throws: new TypeError('offline') }).writer.draft(REQUEST)).toStrictEqual(
      {
        ok: false,
        error: 'network',
      },
    );
  });
});

describe('save', () => {
  test('calls the function of the database with the campaign, the character and its stored columns', async () => {
    const { writer, calls } = fakeApi({ data: 'seat-1' });
    const companion = makeCompanion();
    const { id, schemaVersion, ...data } = companion.character;
    expect(await writer.save('c', companion)).toStrictEqual({
      ok: true,
      value: { seatId: 'seat-1', characterId: id },
    });
    expect(calls).toStrictEqual([
      {
        name: 'add_ai_companion',
        args: { p_campaign: 'c', p_character: id, p_schema_version: schemaVersion, p_data: data },
      },
    ]);
  });

  test('does not send a character that is not one of its schema version', async () => {
    const { writer, calls } = fakeApi({ data: 'seat-1' });
    const broken = {
      ...makeCompanion(),
      character: { ...makeCompanion().character, name: 3 },
    } as never;
    expect(await writer.save('c', broken)).toStrictEqual({ ok: false, error: 'invalid' });
    expect(calls).toStrictEqual([]);
  });

  test.each([
    ['42501', 'forbidden'],
    ['54000', 'too_many'],
    ['22023', 'invalid'],
    ['XX000', 'unknown'],
  ])('maps the error %s of the database to %s', async (code, error) => {
    expect(await fakeApi({ error: { code } }).writer.save('c', makeCompanion())).toStrictEqual({
      ok: false,
      error,
    });
  });

  test.each([
    ['nothing', null],
    ['an empty id', ''],
    ['an id that is not text', 3],
  ])('is unknown when the database answers %s', async (_name, data) => {
    expect(await fakeApi({ data }).writer.save('c', makeCompanion())).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });

  test('is network when the call never got there', async () => {
    expect(
      await fakeApi({ throws: new TypeError('offline') }).writer.save('c', makeCompanion()),
    ).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});
