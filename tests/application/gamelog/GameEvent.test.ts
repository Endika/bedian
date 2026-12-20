import { describe, expect, test } from 'vitest';
import { gameEventFromRow, readRows } from '../../../src/application/gamelog/GameEvent';

const row = (over: Record<string, unknown> = {}) => ({
  seq: 4,
  actor_kind: 'person',
  actor_user_id: 'u1',
  actor_seat_id: null,
  kind: 'message',
  visibility: 'all',
  body: { style: 'speech', text: 'Hola' },
  created_at: '2027-01-01T00:00:00Z',
  ...over,
});

const ID = '10000000-0000-4000-8000-000000000001';

describe('a session line', () => {
  const session = (body: unknown) => gameEventFromRow(row({ kind: 'session', body }))?.content;

  test.each(['start', 'end'])('reads where a session %s', (step) => {
    expect(session({ step, number: 3 })).toStrictEqual({ kind: 'session', step, number: 3 });
  });

  test.each([
    ['a step it does not know', { step: 'pause', number: 3 }],
    ['a number that is not whole', { step: 'start', number: 1.5 }],
    ['no number', { step: 'start' }],
    ['more than it says', { step: 'start', number: 3, extra: 1 }],
    ['nothing', null],
  ])('is left out with %s, as any line it cannot read', (_name, body) => {
    expect(session(body)).toBeUndefined();
  });
});

describe('a rest line', () => {
  const rest = (body: unknown) => gameEventFromRow(row({ kind: 'rest', body }))?.content;
  const bare = { name: 'Ana' };

  test('reads who got what, and what is left out is none', () => {
    expect(
      rest({
        what: 'long',
        day: 2,
        who: [
          { name: 'Ana', hp: 4, exhaustion: { from: 2, to: 1 } },
          { name: 'Bruno', wakes: true },
          bare,
        ],
      }),
    ).toStrictEqual({
      kind: 'rest',
      what: 'long',
      day: 2,
      interrupted: false,
      who: [
        { name: 'Ana', hp: 4, exhaustion: { from: 2, to: 1 }, wakes: false, die: null },
        { name: 'Bruno', hp: null, exhaustion: null, wakes: true, die: null },
        { name: 'Ana', hp: null, exhaustion: null, wakes: false, die: null },
      ],
    });
  });

  test('reads what each ate and drank, the save, the death and what the group spent', () => {
    expect(
      rest({
        what: 'long',
        day: 2,
        who: [
          { name: 'Ana', food: 'little', water: 'all', save: { total: 8, dc: 10 }, dies: true },
          { name: 'Bruno', dies: false },
        ],
        needs: { rations: 3, food_here: true },
      }),
    ).toStrictEqual({
      kind: 'rest',
      what: 'long',
      day: 2,
      interrupted: false,
      who: [
        {
          name: 'Ana',
          hp: null,
          exhaustion: null,
          wakes: false,
          die: null,
          food: 'little',
          water: 'all',
          save: { total: 8, dc: 10 },
          dies: true,
        },
        { name: 'Bruno', hp: null, exhaustion: null, wakes: false, die: null },
      ],
      needs: { rations: 3, foodHere: true, waterNear: false },
    });
    expect(
      rest({ what: 'long', day: 2, who: [], needs: { rations: 0, water_near: true } }),
    ).toMatchObject({
      needs: { rations: 0, foodHere: false, waterNear: true },
    });
  });

  test('reads the save of a night without sleep, and a death it caused', () => {
    expect(
      rest({
        what: 'sleepless',
        day: 2,
        who: [{ name: 'Ana', sleep_save: { total: 7, dc: 15 }, dies: true }],
      }),
    ).toMatchObject({
      who: [{ name: 'Ana', sleepSave: { total: 7, dc: 15 }, dies: true }],
    });
    const plain = rest({ what: 'sleepless', day: 2, who: [{ name: 'Ana' }] });
    expect(plain).toMatchObject({ who: [{ name: 'Ana' }] });
    expect(plain).not.toMatchObject({ who: [{ sleepSave: expect.anything() }] });
  });

  test('is left out with food it does not know, a save that is not one, or rations that are not whole', () => {
    expect(rest({ what: 'long', day: 1, who: [{ name: 'A', food: 'lots' }] })).toBeUndefined();
    expect(rest({ what: 'long', day: 1, who: [{ name: 'A', water: 'lots' }] })).toBeUndefined();
    expect(
      rest({ what: 'long', day: 1, who: [{ name: 'A', save: { total: 1 } }] }),
    ).toBeUndefined();
    expect(
      rest({ what: 'sleepless', day: 1, who: [{ name: 'A', sleep_save: { total: 1 } }] }),
    ).toBeUndefined();
    expect(rest({ what: 'long', day: 1, who: [], needs: { rations: 'x' } })).toBeUndefined();
    expect(rest({ what: 'long', day: 1, who: [], needs: 3 })).toBeUndefined();
  });

  test('reads a night without sleep, and the days a journey closed when it says them', () => {
    expect(rest({ what: 'sleepless', day: 2, who: [bare] })).toMatchObject({
      what: 'sleepless',
      day: 2,
    });
    expect(rest({ what: 'sleepless', day: 2, who: [bare] })).not.toHaveProperty('days');
    expect(rest({ what: 'long', day: 2, days: 30, who: [] })).toMatchObject({ days: 30 });
    expect(rest({ what: 'long', day: 2, days: 'x', who: [] })).toBeUndefined();
  });

  test('reads a short rest, an interrupted one and a die that was spent', () => {
    expect(rest({ what: 'short', day: 2, who: [bare], interrupted: true })).toMatchObject({
      what: 'short',
      interrupted: true,
    });
    expect(rest({ what: 'long', day: 2, who: [], interrupted: true })).toMatchObject({
      what: 'long',
      interrupted: true,
    });
    expect(rest({ what: 'short', day: 2, who: [] })).toMatchObject({ interrupted: false });
    expect(rest({ what: 'spent', day: 2, who: [{ name: 'Ana', hp: 6, die: 8 }] })).toStrictEqual({
      kind: 'rest',
      what: 'spent',
      day: 2,
      interrupted: false,
      who: [{ name: 'Ana', hp: 6, exhaustion: null, wakes: false, die: 8 }],
    });
  });

  test.each([
    ['a kind of rest it does not know', { what: 'nap', day: 1, who: [] }],
    ['a die that is not whole', { what: 'spent', day: 1, who: [{ name: 'A', die: 'x' }] }],
    ['a day that is not whole', { what: 'long', day: 1.5, who: [] }],
    ['no list', { what: 'long', day: 1 }],
    ['someone with no name', { what: 'long', day: 1, who: [{ name: '' }] }],
    ['someone with a name too long', { what: 'long', day: 1, who: [{ name: 'a'.repeat(81) }] }],
    ['a person that is not one', { what: 'long', day: 1, who: [1] }],
    ['hit points that are not whole', { what: 'long', day: 1, who: [{ name: 'A', hp: 'x' }] }],
    ['nothing', null],
  ])('is left out with %s, as any line it cannot read', (_name, body) => {
    expect(rest(body)).toBeUndefined();
  });
});

describe('a line of the mode of the game master', () => {
  const mode = (body: unknown) => gameEventFromRow(row({ kind: 'gm_mode', body }))?.content;

  test.each(['ia', 'copiloto', 'humano'])('reads where the table goes to %s', (value) => {
    expect(mode({ mode: value })).toStrictEqual({ kind: 'gm_mode', mode: value });
  });

  test.each([
    ['a mode it does not know', { mode: 'robot' }],
    ['a mode that is not text', { mode: 1 }],
    ['no mode', {}],
    ['more than it says', { mode: 'ia', extra: 1 }],
    ['nothing', null],
  ])('is left out with %s, as any line it cannot read', (_name, body) => {
    expect(mode(body)).toBeUndefined();
  });
});

describe('gameEventFromRow', () => {
  test('reads a message of a person', () => {
    expect(gameEventFromRow(row())).toStrictEqual({
      seq: 4,
      actor: { kind: 'person', userId: 'u1' },
      visibility: 'all',
      createdAt: '2027-01-01T00:00:00Z',
      content: { kind: 'message', style: 'speech', text: 'Hola' },
    });
  });

  test('reads the token that a message names', () => {
    expect(
      gameEventFromRow(row({ body: { style: 'speech', text: 'Hola', token_id: ID } }))?.content,
    ).toStrictEqual({ kind: 'message', style: 'speech', text: 'Hola', tokenId: ID });
  });

  test('reads the AI and a companion by their actor', () => {
    expect(
      gameEventFromRow(row({ actor_kind: 'ai_gm', actor_user_id: null }))?.actor,
    ).toStrictEqual({
      kind: 'ai_gm',
    });
    expect(
      gameEventFromRow(row({ actor_kind: 'companion', actor_user_id: null, actor_seat_id: 's1' }))
        ?.actor,
    ).toStrictEqual({ kind: 'companion', seatId: 's1' });
  });

  test('reads a narration with or without a speaker', () => {
    expect(
      gameEventFromRow(row({ kind: 'narration', body: { text: 'Truena', speaker: null } }))
        ?.content,
    ).toStrictEqual({ kind: 'narration', text: 'Truena', speaker: null });
    expect(
      gameEventFromRow(row({ kind: 'narration', body: { text: 'Ven', speaker: 'Araña' } }))
        ?.content,
    ).toStrictEqual({ kind: 'narration', text: 'Ven', speaker: 'Araña' });
  });

  test('reads a narration that has no speaker key as one without speaker', () => {
    expect(
      gameEventFromRow(row({ kind: 'narration', body: { text: 'Truena' } }))?.content,
    ).toStrictEqual({
      kind: 'narration',
      text: 'Truena',
      speaker: null,
    });
  });

  test('reads a sealed roll, an open one and a reveal', () => {
    const sealed = { roll_id: ID, spec: '1d20', purpose: '', sealed: true, hidden: 'gm' };
    expect(gameEventFromRow(row({ kind: 'roll', body: sealed }))?.content).toStrictEqual({
      kind: 'roll',
      rollId: ID,
      spec: '1d20',
      purpose: '',
      sealed: true,
      hidden: 'gm',
    });
    const { hidden: _hidden, ...unhidden } = sealed;
    const open = { ...unhidden, sealed: false, total: 12, success: null };
    expect(gameEventFromRow(row({ kind: 'roll', body: open }))?.content).toStrictEqual({
      kind: 'roll',
      rollId: ID,
      spec: '1d20',
      purpose: '',
      sealed: false,
      total: 12,
      success: null,
    });
    expect(
      gameEventFromRow(
        row({ kind: 'roll_revealed', body: { roll_id: ID, total: 3, success: false } }),
      )?.content,
    ).toStrictEqual({ kind: 'roll_revealed', rollId: ID, total: 3, success: false });
  });

  test.each([
    ['a kind this version does not know', { kind: 'move', body: {} }],
    [
      'a sealed roll with a result',
      {
        kind: 'roll',
        body: { roll_id: ID, spec: 'x', purpose: '', sealed: true, hidden: 'gm', total: 1 },
      },
    ],
    [
      'an open roll without a result',
      { kind: 'roll', body: { roll_id: ID, spec: 'x', purpose: '', sealed: false } },
    ],
    [
      'a roll that is neither sealed nor open',
      {
        kind: 'roll',
        body: { roll_id: ID, spec: 'x', purpose: '', sealed: 'yes', total: 1, success: null },
      },
    ],
    ['a message with another style', { body: { style: 'shout', text: 'x' } }],
    [
      'a message with a token that is not a UUID',
      { body: { style: 'ooc', text: 'x', token_id: 'a' } },
    ],
    [
      'a message with a token and an extra key',
      { body: { style: 'ooc', text: 'x', token_id: ID, more: 1 } },
    ],
    ['a message with a token and no text', { body: { style: 'ooc', token_id: ID } }],
    ['a message with an extra key', { body: { style: 'ooc', text: 'x', more: 1 } }],
    ['a person without id', { actor_user_id: null }],
    ['a companion without seat', { actor_kind: 'companion', actor_user_id: null }],
    ['a person with a seat but no id', { actor_user_id: null, actor_seat_id: 's1' }],
    ['a companion with an id but no seat', { actor_kind: 'companion' }],
    ['an unknown actor', { actor_kind: 'robot' }],
    ['a kind that only an object inherits', { kind: 'toString' }],
    ['a visibility that does not exist', { visibility: 'secret' }],
    ['an extra column', { extra: 1 }],
  ])('gives null for %s', (_name, over) => {
    expect(gameEventFromRow(row(over))).toBeNull();
  });

  test('gives null for what is not an object', () => {
    expect(gameEventFromRow(null)).toBeNull();
  });
});

const speechRow = (body: Record<string, unknown>, over: Record<string, unknown> = {}) =>
  row({ kind: 'speech', actor_kind: 'ai_gm', actor_user_id: null, body, ...over });
const SPEECH = { token_id: ID, name: 'Orco', text: 'Grr' };

describe('speech events', () => {
  test('reads a speech with the names of the client', () => {
    expect(gameEventFromRow(speechRow(SPEECH))?.content).toStrictEqual({
      kind: 'speech',
      tokenId: ID,
      name: 'Orco',
      text: 'Grr',
    });
  });

  test('accepts the longest name and text, counted by characters', () => {
    const name = '😀'.repeat(80);
    const text = '😀'.repeat(400);
    expect(gameEventFromRow(speechRow({ ...SPEECH, name, text }))?.content).toMatchObject({
      name,
      text,
    });
    expect(gameEventFromRow(speechRow({ ...SPEECH, name: 'a', text: 'b' }))).not.toBeNull();
  });

  test.each([
    ['an empty name', { ...SPEECH, name: '' }],
    ['a name of 81 characters', { ...SPEECH, name: '😀'.repeat(81) }],
    ['an empty text', { ...SPEECH, text: '' }],
    ['a text of 401 characters', { ...SPEECH, text: '😀'.repeat(401) }],
    ['a name that is not text', { ...SPEECH, name: 3 }],
    ['a token that is not a uuid', { ...SPEECH, token_id: 'orc' }],
    ['a token that is not text', { ...SPEECH, token_id: 7 }],
    ['an extra key', { ...SPEECH, extra: 1 }],
    ['a missing key', { token_id: ID, name: 'Orco' }],
  ])('does not read %s', (_, body) => {
    expect(gameEventFromRow(speechRow(body))).toBeNull();
  });

  test('counts the number of a speech it cannot read, and of a kind it does not know', () => {
    const read = readRows([
      speechRow(SPEECH, { seq: 3 }),
      speechRow({ ...SPEECH, name: '' }, { seq: 2 }),
      speechRow(SPEECH, { seq: 1, kind: 'whisper' }),
    ]);
    expect(read?.events.map((e) => e.seq)).toStrictEqual([3]);
    expect([read?.count, read?.first, read?.last]).toStrictEqual([3, 3, 1]);
  });
});

describe('readRows', () => {
  test('keeps the order, leaves out unknown kinds and counts every row', () => {
    const read = readRows([
      row({ seq: 9 }),
      row({ seq: 8, kind: 'move', body: {} }),
      row({ seq: 7 }),
    ]);
    expect(read?.events.map((event) => event.seq)).toStrictEqual([9, 7]);
    expect([read?.count, read?.first, read?.last]).toStrictEqual([3, 9, 7]);
  });

  test('reads an empty list', () => {
    expect(readRows([])).toStrictEqual({ events: [], count: 0, first: null, last: null });
  });

  test.each([
    ['not a list', {}],
    ['a row with no number', [row(), { seq: 'x' }]],
    ['a row that is not an object', [row(), 4]],
    ['a row that is null', [null]],
  ])('is null for %s', (_name, rows) => expect(readRows(rows)).toBeNull());

  test('does not let one row it cannot read hide the rest, and still counts its number', () => {
    const read = readRows([
      row({ seq: 9, body: { style: 'ooc' } }),
      row({ seq: 8 }),
      row({ seq: 7, actor_kind: 'robot' }),
      row({ seq: 6 }),
      row({ seq: 5, extra: 1 }),
    ]);
    expect(read?.events.map((event) => event.seq)).toStrictEqual([8, 6]);
    expect([read?.count, read?.first, read?.last]).toStrictEqual([5, 9, 5]);
  });
});
