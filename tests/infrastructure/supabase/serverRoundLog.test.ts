import { describe, expect, test } from 'vitest';
import {
  createServerRoundLog,
  GM_AUTHOR,
  ROUND_LINES,
  type ServerRoundApi,
} from '../../../src/infrastructure/supabase/serverRoundLog';
import { UNNAMED_AUTHOR } from '../../../src/infrastructure/supabase/serverSceneSource';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const ANA = 'a0000000-0000-4000-8000-000000000001';
const SEAT = 'd0000000-0000-4000-8000-000000000001';

type Row = {
  seq: number;
  actor_kind: 'person' | 'ai_gm' | 'companion';
  actor_user_id: string | null;
  actor_seat_id: string | null;
  kind: string;
  visibility?: 'all' | 'gm';
  body: unknown;
};

const person = (seq: number, kind: string, body: unknown, user: string | null = ANA): Row => ({
  seq,
  actor_kind: 'person',
  actor_user_id: user,
  actor_seat_id: null,
  kind,
  visibility: 'all',
  body,
});

type Options = {
  events?: Row[];
  eventsError?: boolean;
  eventsNull?: boolean;
  profiles?: { id: string; display_name: string }[];
  profilesError?: boolean;
  seats?: { seat_id: string; characters: { data: unknown } }[];
};

function fakeApi(options: Options = {}) {
  const calls: unknown[] = [];
  const api = {
    from(table: string) {
      if (table === 'game_events') {
        return {
          select: (columns: string) => ({
            eq: (c: string, v: string) => ({
              in: (c2: string, visibility: string[]) => ({
                lte: (c3: string, seq: number) => ({
                  order: (c4: string, o: object) => ({
                    async limit(count: number) {
                      calls.push({
                        table,
                        columns,
                        eq: [c, v],
                        in: [c2, visibility],
                        lte: [c3, seq],
                        order: [c4, o],
                        count,
                      });
                      const data = [...(options.events ?? [])].reverse();
                      if (options.eventsNull) return { data: null, error: null };
                      return { data, error: options.eventsError ? { code: 'x' } : null };
                    },
                  }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === 'profiles') {
        return {
          select: (columns: string) => ({
            async in(c: string, ids: string[]) {
              calls.push({ table, columns, in: [c, ids] });
              return options.profilesError
                ? { data: null, error: { code: 'x' } }
                : { data: options.profiles ?? [], error: null };
            },
          }),
        };
      }
      return {
        select: (columns: string) => ({
          in: (c: string, ids: string[]) => ({
            async eq(c2: string, v: boolean) {
              calls.push({ table, columns, in: [c, ids], eq: [c2, v] });
              return { data: options.seats ?? [], error: null };
            },
          }),
        }),
      };
    },
  } as unknown as ServerRoundApi;
  return { api, calls };
}

describe('the lines of a step', () => {
  test('asks for the last events everybody sees, up to where the answer goes, newest first', async () => {
    const { api, calls } = fakeApi();
    await createServerRoundLog(api).recent({ campaignId: CAMPAIGN, upTo: 17, withGm: false });
    expect(ROUND_LINES).toBe(30);
    expect(calls).toStrictEqual([
      {
        table: 'game_events',
        columns: 'seq, actor_kind, actor_user_id, actor_seat_id, kind, visibility, body',
        eq: ['campaign_id', CAMPAIGN],
        in: ['visibility', ['all']],
        lte: ['seq', 17],
        order: ['seq', { ascending: false }],
        count: 60,
      },
    ]);
  });

  test('reads what only the game master sees when the step is the game master', async () => {
    const { api, calls } = fakeApi();
    await createServerRoundLog(api).recent({ campaignId: CAMPAIGN, upTo: 5, withGm: true });
    expect(calls[0]).toMatchObject({ in: ['visibility', ['all', 'gm']], lte: ['seq', 5] });
  });

  test('reads everything there is when no limit is given', async () => {
    const { api, calls } = fakeApi();
    await createServerRoundLog(api).recent({ campaignId: CAMPAIGN, upTo: null, withGm: false });
    expect(calls[0]).toMatchObject({ lte: ['seq', Number.MAX_SAFE_INTEGER] });
  });

  test('says the lines oldest first, with who said them and how', async () => {
    const { api } = fakeApi({
      profiles: [{ id: ANA, display_name: 'Ana' }],
      seats: [{ seat_id: SEAT, characters: { data: { name: 'Bran' } } }],
      events: [
        person(1, 'message', { style: 'action', text: 'Abro la puerta.' }),
        person(2, 'message', { style: 'ooc', text: 'Un momento.' }),
        { ...person(3, 'narration', { text: 'Cruje.' }, null), actor_kind: 'ai_gm' },
        {
          ...person(4, 'narration', { text: 'Dice.', speaker: 'Un guardia' }, null),
          actor_kind: 'ai_gm',
        },
        {
          ...person(5, 'speech', { token_id: 't', name: 'Bran', text: 'Cuidado.' }, null),
          actor_kind: 'companion',
          actor_seat_id: SEAT,
        },
        person(6, 'roll', { spec: '1d20+5', purpose: 'Sigilo', sealed: false, total: 17 }),
        person(7, 'roll', { spec: '1d20', purpose: 'Percepción', sealed: true, hidden: 'gm' }),
      ],
    });
    expect(
      await createServerRoundLog(api).recent({ campaignId: CAMPAIGN, upTo: null, withGm: true }),
    ).toStrictEqual([
      { author: 'Ana', text: 'Abro la puerta.' },
      { author: 'Ana', text: '(fuera de personaje) Un momento.' },
      { author: GM_AUTHOR, text: 'Cruje.' },
      { author: 'Un guardia', text: 'Dice.' },
      { author: 'Bran', text: 'Cuidado.' },
      { author: 'Ana', text: 'tira 1d20+5 (Sigilo): 17' },
      { author: 'Ana', text: 'tira 1d20 (Percepción)' },
    ]);
  });

  test('says the rolls of the AI game master as the game master', async () => {
    const { api } = fakeApi({
      events: [
        {
          ...person(1, 'roll', { spec: '1d20', purpose: 'Sigilo', sealed: false, total: 9 }, null),
          actor_kind: 'ai_gm',
        },
      ],
    });
    expect(
      await createServerRoundLog(api).recent({ campaignId: CAMPAIGN, upTo: null, withGm: false }),
    ).toStrictEqual([{ author: GM_AUTHOR, text: 'tira 1d20 (Sigilo): 9' }]);
  });

  test('names the author of a roll as the person or the companion it belongs to', async () => {
    const roll = { spec: '1d4', purpose: 'Sigilo', sealed: false, total: 2 };
    const { api } = fakeApi({
      profiles: [{ id: ANA, display_name: 'Ana' }],
      seats: [{ seat_id: SEAT, characters: { data: { name: 'Bran' } } }],
      events: [
        person(1, 'roll', roll),
        { ...person(2, 'roll', roll, null), actor_kind: 'companion', actor_seat_id: SEAT },
      ],
    });
    expect(
      await createServerRoundLog(api).recent({ campaignId: CAMPAIGN, upTo: null, withGm: false }),
    ).toStrictEqual([
      { author: 'Ana', text: 'tira 1d4 (Sigilo): 2' },
      { author: 'Bran', text: 'tira 1d4 (Sigilo): 2' },
    ]);
  });

  test('uses a neutral name for a person or a companion it cannot name', async () => {
    const { api } = fakeApi({
      events: [
        person(1, 'message', { style: 'speech', text: 'Hola.' }),
        {
          ...person(2, 'speech', { token_id: 't', name: 'Bran', text: 'Eh.' }, null),
          actor_kind: 'companion',
          actor_seat_id: SEAT,
        },
        {
          ...person(3, 'roll', { spec: '1d4', purpose: '', sealed: false, total: 2 }, null),
          actor_kind: 'companion',
          actor_seat_id: SEAT,
        },
      ],
      seats: [{ seat_id: SEAT, characters: { data: { name: 7 } } }],
    });
    expect(
      await createServerRoundLog(api).recent({ campaignId: CAMPAIGN, upTo: null, withGm: false }),
    ).toStrictEqual([
      { author: UNNAMED_AUTHOR, text: 'Hola.' },
      { author: 'Bran', text: 'Eh.' },
      { author: UNNAMED_AUTHOR, text: 'tira 1d4 (): 2' },
    ]);
  });

  test('asks for the names only of whom the lines name', async () => {
    const { api, calls } = fakeApi({
      events: [
        person(1, 'message', { style: 'action', text: 'a' }),
        person(2, 'message', { style: 'action', text: 'b' }),
      ],
      profiles: [{ id: ANA, display_name: 'Ana' }],
    });
    await createServerRoundLog(api).recent({ campaignId: CAMPAIGN, upTo: null, withGm: false });
    expect(calls.slice(1)).toStrictEqual([
      { table: 'profiles', columns: 'id, display_name', in: ['id', [ANA]] },
    ]);
  });

  test('asks for no names when nobody person or seat spoke', async () => {
    const { api, calls } = fakeApi({
      events: [{ ...person(1, 'narration', { text: 'x' }, null), actor_kind: 'ai_gm' }],
    });
    await createServerRoundLog(api).recent({ campaignId: CAMPAIGN, upTo: null, withGm: false });
    expect(calls).toHaveLength(1);
  });

  test('looks the seats of companions up by their principal character', async () => {
    const { api, calls } = fakeApi({
      events: [
        {
          ...person(1, 'speech', { token_id: 't', name: 'Bran', text: 'Eh.' }, null),
          actor_kind: 'companion',
          actor_seat_id: SEAT,
        },
      ],
    });
    await createServerRoundLog(api).recent({ campaignId: CAMPAIGN, upTo: null, withGm: false });
    expect(calls[1]).toStrictEqual({
      table: 'seat_characters',
      columns: 'seat_id, characters!inner(data)',
      in: ['seat_id', [SEAT]],
      eq: ['principal', true],
    });
  });

  test.each([
    ['a body that is no object', person(1, 'message', 'x')],
    ['a body that is null', person(1, 'message', null)],
    ['a reveal that looks like a voice', person(1, 'roll_revealed', { text: 'a', name: 'b' })],
    ['a reveal that looks like a roll', person(1, 'roll_revealed', { spec: '1d4', purpose: '' })],
    ['a message without text', person(1, 'message', { style: 'action' })],
    ['a narration without text', person(1, 'narration', {})],
    ['a speech without text', person(1, 'speech', { name: 'Bran' })],
    ['a speech without a name', person(1, 'speech', { text: 'Eh.' })],
    ['a roll without a spec', person(1, 'roll', { purpose: 'x' })],
    ['a roll without a purpose', person(1, 'roll', { spec: '1d4' })],
    ['a reveal of a roll', person(1, 'roll_revealed', { roll_id: 'x', total: 3, success: null })],
  ])('leaves out %s', async (_name, row) => {
    const { api } = fakeApi({ events: [row] });
    expect(
      await createServerRoundLog(api).recent({ campaignId: CAMPAIGN, upTo: null, withGm: false }),
    ).toStrictEqual([]);
  });

  test('throws when the record or the names cannot be read', async () => {
    const log = (options: Options) =>
      createServerRoundLog(fakeApi(options).api).recent({
        campaignId: CAMPAIGN,
        upTo: null,
        withGm: false,
      });
    await expect(log({ eventsError: true })).rejects.toThrow(/round lookup failed/);
    await expect(log({ eventsNull: true })).rejects.toThrow(/round lookup failed/);
    await expect(
      log({ events: [person(1, 'message', { style: 'action', text: 'a' })], profilesError: true }),
    ).rejects.toThrow(/round lookup failed/);
  });
});

const TOKEN_A = 'a0000000-0000-4000-8000-0000000000a1';
const TOKEN_B = 'a0000000-0000-4000-8000-0000000000b2';
const COMBAT = 'f0000000-0000-4000-8000-000000000001';
const TWIN = 'e0000000-0000-4000-8000-000000000001';

const gmRow = (
  seq: number,
  kind: string,
  body: unknown,
  visibility: 'all' | 'gm' = 'all',
): Row => ({
  seq,
  actor_kind: 'ai_gm',
  actor_user_id: null,
  actor_seat_id: null,
  kind,
  visibility,
  body,
});

const recent = async (events: Row[], withGm = true) =>
  createServerRoundLog(fakeApi({ events }).api).recent({
    campaignId: CAMPAIGN,
    upTo: null,
    withGm,
  });

describe('the combat in the lines of a step', () => {
  const attack = (who: unknown, extra: object = {}) => ({
    roll_id: 'r1',
    what: 'attack',
    who,
    spec: '1d20+4',
    total: 17,
    target: { token_id: TOKEN_B, name: 'Aria' },
    label: 'Garras',
    against: 15,
    outcome: 'hit',
    damage: { roll_id: 'r2', spec: '1d6+2', total: 7, damage_type_id: 'slashing' },
    ...extra,
  });

  test('says a roll as the text of the chat does, by whoever rolls it', async () => {
    expect(
      await recent([gmRow(1, 'combat_roll', attack({ token_id: TOKEN_A, name: 'Gul' }))]),
    ).toStrictEqual([
      {
        author: 'Gul',
        text: 'ataca a Aria con Garras: 17 contra CA 15. Impacta: 7 de daño cortante',
      },
    ]);
  });

  test('says «Desconocido» for a creature that is not seen, and never more', async () => {
    expect(
      await recent([
        gmRow(1, 'combat_roll', (({ label, against, ...told }) => told)(attack(null))),
      ]),
    ).toStrictEqual([
      { author: 'Desconocido', text: 'ataca a Aria: 17. Impacta: 7 de daño cortante' },
    ]);
  });

  test('says an effect and a marker, the marker by nobody in particular', async () => {
    expect(
      await recent([
        gmRow(1, 'combat_effect', { what: 'down', who: { token_id: TOKEN_B, name: 'Aria' } }),
        gmRow(2, 'combat', { combat_id: COMBAT, step: 'round', round: 2 }),
        gmRow(3, 'combat', {
          combat_id: COMBAT,
          step: 'turn',
          round: 2,
          who: { token_id: TOKEN_A, name: 'Gul' },
        }),
      ]),
    ).toStrictEqual([
      { author: 'Aria', text: 'cae' },
      { author: 'Combate', text: 'Asalto 2' },
      { author: 'Combate', text: 'Turno de Gul' },
    ]);
  });

  test.each([
    ['a body that is not a record', gmRow(1, 'combat', 'round')],
    [
      'a marker that says more than it should',
      gmRow(1, 'combat', { combat_id: COMBAT, step: 'round', round: 2, secret: 'x' }),
    ],
    [
      'a roll with no total',
      gmRow(1, 'combat_roll', { roll_id: 'r', what: 'attack', who: null, spec: '1d20' }),
    ],
    [
      'an effect of a kind that does not exist',
      gmRow(1, 'combat_effect', { what: 'explode', who: null }),
    ],
  ])('leaves out %s', async (_name, row) => {
    expect(await recent([row])).toStrictEqual([]);
  });

  test('leaves out the line of an area, which is only drawn and says nothing', async () => {
    expect(
      await recent([gmRow(1, 'combat_area', { who: null, shape: 'sphere', cells: [1, 2] })]),
    ).toStrictEqual([]);
  });

  test('leaves out a kind that is not of a combat, even one named as an inherited key', async () => {
    expect(await recent([gmRow(1, 'toString', {}), gmRow(2, 'combat_unknown', {})])).toStrictEqual(
      [],
    );
  });
});

describe('the lines that say who runs the game', () => {
  test('are no part of the scene: the model is not told of them, nor of a session', async () => {
    expect(
      await recent([
        gmRow(1, 'gm_mode', { mode: 'humano' }),
        gmRow(2, 'session', { step: 'start', number: 1 }),
      ]),
    ).toStrictEqual([]);
  });
});

describe('the twins of a combat line', () => {
  const effect = (seq: number, visibility: 'all' | 'gm', text: string, twin?: string) =>
    gmRow(
      seq,
      'combat_effect',
      { what: 'heal', who: { token_id: TOKEN_A, name: text }, ...(twin ? { twin } : {}) },
      visibility,
    );
  const names = async (events: Row[], withGm: boolean) =>
    (await recent(events, withGm)).map(({ author }) => author);

  test('leave to the game master the line of its own and to the party the one it is told', async () => {
    const both = [effect(1, 'gm', 'Verdad', TWIN), effect(2, 'all', 'Dicho', TWIN)];
    expect(await names(both, true)).toStrictEqual(['Verdad']);
    expect(await names(both.slice(1), false)).toStrictEqual(['Dicho']);
  });

  test('keep every line that has no twin, whatever the game master has of its own', async () => {
    const other = 'e0000000-0000-4000-8000-000000000002';
    const lines = [
      effect(1, 'gm', 'Solo máster'),
      effect(2, 'all', 'Sin gemelo'),
      effect(3, 'gm', 'Verdad', TWIN),
      effect(4, 'all', 'Dicho', TWIN),
      effect(5, 'all', 'Otro gemelo', other),
      gmRow(6, 'message', { style: 'action', text: 'Hola' }),
      gmRow(7, 'message', null, 'gm'),
      gmRow(8, 'message', null),
    ];
    expect(await names(lines, true)).toStrictEqual([
      'Solo máster',
      'Sin gemelo',
      'Verdad',
      'Otro gemelo',
      'Máster',
    ]);
  });

  test('are dropped before the lines are counted, so that a fight is not read by half', async () => {
    const pairs = Array.from({ length: ROUND_LINES }, (_, index) => [
      effect(
        index * 2 + 1,
        'gm',
        `V${index}`,
        `e0000000-0000-4000-8000-0000000001${String(index).padStart(2, '0')}`,
      ),
      effect(
        index * 2 + 2,
        'all',
        `D${index}`,
        `e0000000-0000-4000-8000-0000000001${String(index).padStart(2, '0')}`,
      ),
    ]).flat();
    const told = await names(pairs, true);
    expect(told).toHaveLength(ROUND_LINES);
    expect(told[0]).toBe('V0');
    expect(told.at(-1)).toBe(`V${ROUND_LINES - 1}`);
  });

  test('leave the last thirty lines of a record that has none', async () => {
    const lines = Array.from({ length: ROUND_LINES * 2 }, (_, index) =>
      person(index + 1, 'message', { style: 'action', text: `L${index + 1}` }),
    );
    const told = await recent(lines, false);
    expect(told).toHaveLength(ROUND_LINES);
    expect(told[0]?.text).toBe(`L${ROUND_LINES + 1}`);
  });
});
