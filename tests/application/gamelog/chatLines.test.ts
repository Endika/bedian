import { describe, expect, test } from 'vitest';
import {
  mergeEvents,
  portraitInitial,
  toChatLines,
} from '../../../src/application/gamelog/chatLines';
import type { GameActor, GameEvent } from '../../../src/application/gamelog/GameEvent';

const ID = '10000000-0000-4000-8000-000000000001';
const ana: GameActor = { kind: 'person', userId: 'ana' };
const who = (actor: GameActor) => (actor.kind === 'person' ? 'Ana' : 'Máster');

const event = (seq: number, content: GameEvent['content'], actor: GameActor = ana): GameEvent => ({
  seq,
  actor,
  visibility: 'all',
  createdAt: `2027-01-01T00:00:0${seq}Z`,
  content,
});

describe('mergeEvents', () => {
  test('sorts by number, drops repeats and lets the new one win', () => {
    const a = event(1, { kind: 'message', style: 'ooc', text: 'a' });
    const b = event(2, { kind: 'message', style: 'ooc', text: 'b' });
    const b2 = event(2, { kind: 'message', style: 'ooc', text: 'b2' });
    expect(mergeEvents([b, a], [b2])).toStrictEqual([a, b2]);
  });

  test('keeps what is held when nothing comes', () => {
    const a = event(1, { kind: 'message', style: 'ooc', text: 'a' });
    expect(mergeEvents([a], [])).toStrictEqual([a]);
    expect(mergeEvents([], [])).toStrictEqual([]);
  });
});

describe('toChatLines', () => {
  test('shows a speech event as speech of the token, not of whoever wrote it', () => {
    const speech = { kind: 'speech', tokenId: ID, name: 'Orco', text: 'Grr' } as const;
    expect(toChatLines([event(1, speech, { kind: 'ai_gm' })], () => 'Máster')).toStrictEqual([
      {
        seq: 1,
        who: 'Orco',
        createdAt: '2027-01-01T00:00:01Z',
        by: { actor: { kind: 'ai_gm' }, tokenId: ID },
        kind: 'speech',
        text: 'Grr',
      },
    ]);
  });

  test.each(['action', 'speech', 'ooc'] as const)('shows a %s message as such', (style) => {
    expect(toChatLines([event(1, { kind: 'message', style, text: 'x' })], who)).toStrictEqual([
      {
        seq: 1,
        who: 'Ana',
        createdAt: '2027-01-01T00:00:01Z',
        by: { actor: ana },
        kind: style,
        text: 'x',
      },
    ]);
  });

  test('names the token a message was said through', () => {
    const [line] = toChatLines(
      [event(1, { kind: 'message', style: 'speech', text: 'x', tokenId: ID })],
      who,
    );
    expect(line?.by).toStrictEqual({ actor: ana, tokenId: ID });
  });

  test('calls a message by the token it was said through while the token is known', () => {
    const said = event(1, { kind: 'message', style: 'speech', text: 'x', tokenId: ID });
    const named = (id: string) => (id === ID ? 'Pipo Uno' : undefined);
    expect(toChatLines([said], who, {}, named)[0]?.who).toBe('Pipo Uno');
    expect(toChatLines([said], who, {}, () => undefined)[0]?.who).toBe('Ana');
    expect(toChatLines([said], who)[0]?.who).toBe('Ana');
  });

  test('keeps the name of the person for a message with no token, and asks nothing', () => {
    const asked: string[] = [];
    const said = event(1, { kind: 'message', style: 'speech', text: 'x' });
    const lines = toChatLines([said], who, {}, (id) => {
      asked.push(id);
      return 'Otro';
    });
    expect(lines[0]?.who).toBe('Ana');
    expect(asked).toStrictEqual([]);
  });

  test('shows a narration of the AI', () => {
    expect(
      toChatLines(
        [event(1, { kind: 'narration', text: 'Truena', speaker: null }, { kind: 'ai_gm' })],
        who,
      ),
    ).toStrictEqual([
      {
        seq: 1,
        who: 'Máster',
        createdAt: '2027-01-01T00:00:01Z',
        by: { actor: { kind: 'ai_gm' } },
        kind: 'narration',
        text: 'Truena',
      },
    ]);
  });

  test('shows an open roll with its result', () => {
    const open = {
      kind: 'roll',
      rollId: ID,
      spec: '1d20',
      purpose: 'Sigilo',
      sealed: false,
      total: 14,
      success: true,
    } as const;
    expect(toChatLines([event(1, open)], who)).toStrictEqual([
      {
        seq: 1,
        who: 'Ana',
        createdAt: '2027-01-01T00:00:01Z',
        by: { actor: ana },
        kind: 'roll',
        spec: '1d20',
        purpose: 'Sigilo',
        sealed: false,
        total: 14,
        success: true,
        revealedBy: null,
        private: false,
      },
    ]);
  });

  test('shows a sealed roll without a result', () => {
    const sealed = {
      kind: 'roll',
      rollId: ID,
      spec: '1d20',
      purpose: '',
      sealed: true,
      hidden: 'gm',
    } as const;
    expect(toChatLines([event(1, sealed)], who)).toStrictEqual([
      {
        seq: 1,
        who: 'Ana',
        createdAt: '2027-01-01T00:00:01Z',
        by: { actor: ana },
        kind: 'roll',
        spec: '1d20',
        purpose: '',
        sealed: true,
        rollId: ID,
        hidden: 'gm',
      },
    ]);
  });

  test('opens a sealed roll with its reveal and does not show the reveal apart', () => {
    const sealed = {
      kind: 'roll',
      rollId: ID,
      spec: '1d20',
      purpose: '',
      sealed: true,
      hidden: 'gm',
    } as const;
    const lines = toChatLines(
      [event(1, sealed), event(2, { kind: 'roll_revealed', rollId: ID, total: 7, success: false })],
      who,
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      kind: 'roll',
      sealed: false,
      total: 7,
      success: false,
      revealedBy: 'Ana',
      private: false,
    });
  });

  test('says who revealed a roll, which is not who rolled it', () => {
    const sealed = {
      kind: 'roll',
      rollId: ID,
      spec: '1d20',
      purpose: '',
      sealed: true,
      hidden: 'gm',
    } as const;
    const [line] = toChatLines(
      [
        event(1, sealed),
        event(2, { kind: 'roll_revealed', rollId: ID, total: 7, success: null }, { kind: 'ai_gm' }),
      ],
      who,
    );
    expect(line).toMatchObject({ who: 'Ana', revealedBy: 'Máster' });
  });

  test('opens a sealed roll for a reader who may read its secret, as private to them', () => {
    const sealed = {
      kind: 'roll',
      rollId: ID,
      spec: '1d20',
      purpose: '',
      sealed: true,
      hidden: 'self',
    } as const;
    const [line] = toChatLines([event(1, sealed)], who, { [ID]: { total: 11, success: true } });
    expect(line).toMatchObject({
      kind: 'roll',
      sealed: false,
      total: 11,
      success: true,
      revealedBy: null,
      private: true,
    });
    const [other] = toChatLines([event(1, sealed)], who, {
      'someone-else': { total: 1, success: null },
    });
    expect(other).toMatchObject({ sealed: true, hidden: 'self' });
  });

  test('shows a reveal alone when its roll is not among the events', () => {
    expect(
      toChatLines([event(2, { kind: 'roll_revealed', rollId: ID, total: 7, success: null })], who),
    ).toStrictEqual([
      {
        seq: 2,
        who: 'Ana',
        createdAt: '2027-01-01T00:00:02Z',
        by: { actor: ana },
        kind: 'reveal',
        total: 7,
        success: null,
      },
    ]);
  });

  test('shows an open roll as it is even if a reveal of it exists', () => {
    const open = {
      kind: 'roll',
      rollId: ID,
      spec: '1d20',
      purpose: '',
      sealed: false,
      total: 3,
      success: null,
    } as const;
    const lines = toChatLines(
      [event(1, open), event(2, { kind: 'roll_revealed', rollId: ID, total: 9, success: null })],
      who,
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ total: 3 });
  });
});

describe('portraitInitial', () => {
  test.each([
    ['ana', 'A'],
    ['  Éva', 'É'],
    ['😀 Risas', '😀'],
    ['', '?'],
    ['   ', '?'],
  ])('is the first letter of %j: %j', (name, initial) => {
    expect(portraitInitial(name)).toBe(initial);
  });
});
