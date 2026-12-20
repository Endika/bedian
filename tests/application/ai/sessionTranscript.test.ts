import { describe, expect, test } from 'vitest';
import {
  GM_NAME,
  LINE_LIMIT,
  transcriptOf,
  UNNAMED_NAME,
} from '../../../src/application/ai/sessionTranscript';
import { COMBAT, ID, line, TWIN } from './sessionLines';

const ROLL = '40000000-0000-4000-8000-000000000004';

describe('what a line says', () => {
  test('a message, by the name of its character and by its style', () => {
    const lines = [
      line(1, { kind: 'message', style: 'speech', text: 'Hola' }),
      line(2, { kind: 'message', style: 'action', text: 'abre la puerta' }),
      line(3, { kind: 'message', style: 'ooc', text: 'vuelvo en un minuto' }),
    ];
    expect(transcriptOf('group', lines)).toStrictEqual([
      'Aldara dice: Hola',
      'Aldara (acción): abre la puerta',
      'Aldara (fuera de personaje): vuelvo en un minuto',
    ]);
  });

  test('a narration, by its speaker or by the game master', () => {
    const lines = [
      line(1, { kind: 'narration', text: 'Llueve.', speaker: null }),
      line(2, { kind: 'narration', text: 'Pasad.', speaker: 'El posadero' }),
    ];
    expect(transcriptOf('group', lines)).toStrictEqual([
      'Máster narra: Llueve.',
      'El posadero narra: Pasad.',
    ]);
  });

  test('a speech, by the name it carries', () => {
    expect(
      transcriptOf('group', [line(1, { kind: 'speech', tokenId: ID, name: 'Orco', text: 'Grr' })]),
    ).toStrictEqual(['Orco dice: Grr']);
  });

  test('an open roll, with its purpose and how it went', () => {
    const open = { kind: 'roll', rollId: ROLL, spec: '1d20', sealed: false } as const;
    expect(
      transcriptOf('group', [
        line(1, { ...open, purpose: 'sigilo', total: 17, success: true }),
        line(2, { ...open, purpose: 'sigilo', total: 3, success: false }),
        line(3, { ...open, purpose: '', total: 9, success: null }),
      ]),
    ).toStrictEqual([
      'Aldara tira 1d20 (sigilo): 17 (éxito)',
      'Aldara tira 1d20 (sigilo): 3 (fallo)',
      'Aldara tira 1d20: 9',
    ]);
  });

  test('a combat line, with who it is about, and a marker alone', () => {
    const lines = [
      line(1, { kind: 'combat', combatId: COMBAT, step: 'start', round: 1 }),
      line(2, {
        kind: 'combat_effect',
        what: 'down',
        who: { tokenId: ID, name: 'Orco' },
      }),
      line(3, { kind: 'combat_effect', what: 'down', who: null }),
    ];
    expect(transcriptOf('group', lines)).toStrictEqual([
      '¡Combate!',
      'Orco cae',
      'Desconocido cae',
    ]);
  });

  test('a day that ends is told with what each person got', () => {
    const rest = {
      kind: 'rest' as const,
      what: 'long' as const,
      day: 2,
      interrupted: false,
      who: [{ name: 'Ana', hp: 12, exhaustion: null, wakes: false, die: null }],
    };
    expect(transcriptOf('group', [line(1, rest)])).toStrictEqual([
      'Descanso largo del día 2. Ana recupera 12 PG.',
    ]);
    expect(transcriptOf('group', [line(1, { ...rest, what: 'short', who: [] })])).toStrictEqual([
      'Descanso corto del día 2.',
    ]);
  });

  test('the lines of a session itself are no part of what happened', () => {
    expect(
      transcriptOf('gm', [line(1, { kind: 'session', step: 'start', number: 1 })]),
    ).toStrictEqual([]);
  });

  test('the line that says who runs the game is no part of what happened', () => {
    expect(transcriptOf('gm', [line(1, { kind: 'gm_mode', mode: 'ia' })])).toStrictEqual([]);
    expect(transcriptOf('group', [line(1, { kind: 'gm_mode', mode: 'humano' })])).toStrictEqual([]);
    const area = { kind: 'combat_area', who: null, shape: 'cube', cells: [4] } as const;
    expect(transcriptOf('gm', [line(2, area)])).toStrictEqual([]);
    expect(transcriptOf('group', [line(2, area)])).toStrictEqual([]);
  });

  test('the AI is the game master, a companion has the name of its character', () => {
    const lines = [
      line(
        1,
        { kind: 'message', style: 'speech', text: 'a' },
        { actor: { kind: 'ai_gm' }, author: 'Otra' },
      ),
      line(
        2,
        { kind: 'message', style: 'speech', text: 'b' },
        {
          actor: { kind: 'companion', seatId: 'seat' },
          author: 'Compañera',
        },
      ),
    ];
    expect(transcriptOf('group', lines)).toStrictEqual(['Máster dice: a', 'Compañera dice: b']);
  });

  test('who plays no character is the game master if they run the table, and a player if not', () => {
    const say = { kind: 'message', style: 'speech', text: 'x' } as const;
    expect(
      transcriptOf('group', [
        line(1, say, { author: null, runsTable: true }),
        line(2, say, { author: null, runsTable: false }),
      ]),
    ).toStrictEqual([`${GM_NAME} dice: x`, `${UNNAMED_NAME} dice: x`]);
  });

  test('a line that is too long is cut, and says so; one of exactly the limit is not', () => {
    const exact = 'a'.repeat(LINE_LIMIT - 'Aldara dice: '.length);
    const long = `${exact}b`;
    const [kept, cut] = transcriptOf('group', [
      line(1, { kind: 'message', style: 'speech', text: exact }),
      line(2, { kind: 'message', style: 'speech', text: long }),
    ]);
    expect(kept).toBe(`Aldara dice: ${exact}`);
    expect(Array.from(kept as string)).toHaveLength(LINE_LIMIT);
    expect(cut).toBe(`Aldara dice: ${exact}…`);
  });

  test('a line is cut by letters, never in the middle of one', () => {
    const [cut] = transcriptOf('group', [
      line(1, { kind: 'message', style: 'speech', text: '😀'.repeat(LINE_LIMIT) }),
    ]);
    expect(cut).toBe(`Aldara dice: ${'😀'.repeat(LINE_LIMIT - 'Aldara dice: '.length)}…`);
  });
});

describe('the group reads only what is for everyone', () => {
  const secret = line(
    2,
    { kind: 'narration', text: 'El posadero es el espía', speaker: null },
    { visibility: 'gm', actor: { kind: 'ai_gm' }, author: null },
  );
  const whisper = line(
    3,
    { kind: 'narration', text: 'Notas un olor raro', speaker: null },
    { visibility: 'person', actor: { kind: 'ai_gm' }, author: null },
  );
  const said = line(1, { kind: 'message', style: 'speech', text: 'Hola' });

  test('a line for the game master, or for one person, is not in the text', () => {
    const text = transcriptOf('group', [said, secret, whisper]).join('\n');
    expect(text).toBe('Aldara dice: Hola');
    expect(text).not.toContain('espía');
    expect(text).not.toContain('olor');
  });

  test('the game master reads all of them, in order', () => {
    expect(transcriptOf('gm', [said, secret, whisper])).toStrictEqual([
      'Aldara dice: Hola',
      'Máster narra: El posadero es el espía',
      'Máster narra: Notas un olor raro',
    ]);
  });

  test('a twin line counts once for each reader: the group the one for everyone, the game master its own', () => {
    const truth = line(
      1,
      {
        kind: 'combat_effect',
        what: 'down',
        who: { tokenId: ID, name: 'Capitán Vex' },
        twin: TWIN,
      },
      { visibility: 'gm' },
    );
    const told = line(
      2,
      {
        kind: 'combat_effect',
        what: 'down',
        who: { tokenId: ID, name: 'Encapuchado' },
        twin: TWIN,
      },
      { visibility: 'all' },
    );
    expect(transcriptOf('group', [truth, told])).toStrictEqual(['Encapuchado cae']);
    expect(transcriptOf('gm', [truth, told])).toStrictEqual(['Capitán Vex cae']);
  });

  test('a line for everyone with a twin that has no mate is kept by the game master too', () => {
    const alone = line(1, {
      kind: 'combat_effect',
      what: 'down',
      who: { tokenId: ID, name: 'Orco' },
      twin: TWIN,
    });
    expect(transcriptOf('gm', [alone])).toStrictEqual(['Orco cae']);
  });

  test('two twin pairs do not take each other away', () => {
    const other = '50000000-0000-4000-8000-000000000005';
    const down = (seq: number, name: string, twin: string, visibility: 'all' | 'gm') =>
      line(
        seq,
        { kind: 'combat_effect', what: 'down', who: { tokenId: ID, name }, twin },
        { visibility },
      );
    const lines = [
      down(1, 'Real A', TWIN, 'gm'),
      down(2, 'Falso A', TWIN, 'all'),
      down(3, 'Falso B', other, 'all'),
    ];
    expect(transcriptOf('gm', lines)).toStrictEqual(['Real A cae', 'Falso B cae']);
  });

  test('a line for the game master with no twin takes away none of the lines for everyone', () => {
    const lines = [
      line(1, { kind: 'message', style: 'speech', text: 'secreto' }, { visibility: 'gm' }),
      line(2, { kind: 'message', style: 'speech', text: 'x' }),
    ];
    expect(transcriptOf('gm', lines)).toStrictEqual(['Aldara dice: secreto', 'Aldara dice: x']);
  });

  test('a line that carries no twin is never mistaken for one', () => {
    const lines = [
      line(
        1,
        { kind: 'combat_effect', what: 'down', who: { tokenId: ID, name: 'A' }, twin: TWIN },
        {
          visibility: 'gm',
        },
      ),
      line(2, { kind: 'message', style: 'speech', text: 'x' }),
    ];
    expect(transcriptOf('gm', lines)).toStrictEqual(['A cae', 'Aldara dice: x']);
  });
});

describe('a sealed roll', () => {
  const sealed = (hidden: 'gm' | 'self') =>
    line(1, {
      kind: 'roll',
      rollId: ROLL,
      spec: '1d20',
      purpose: 'trampa del cofre',
      sealed: true,
      hidden,
    });
  const reveal = line(
    2,
    { kind: 'roll_revealed', rollId: ROLL, total: 4, success: false },
    { author: null, runsTable: true },
  );

  test.each(['gm', 'self'] as const)(
    'that nobody opened is not in the text of the group, not even that it was made (%s)',
    (hidden) => {
      expect(transcriptOf('group', [sealed(hidden)])).toStrictEqual([]);
    },
  );

  test('the game master knows it was made, and what for', () => {
    expect(transcriptOf('gm', [sealed('gm')])).toStrictEqual([
      'Aldara tira 1d20 en secreto (trampa del cofre)',
    ]);
    expect(
      transcriptOf('gm', [
        line(1, {
          kind: 'roll',
          rollId: ROLL,
          spec: '1d20',
          purpose: '',
          sealed: true,
          hidden: 'gm',
        }),
      ]),
    ).toStrictEqual(['Aldara tira 1d20 en secreto']);
  });

  test('once opened, the group is told whose it was, what for and what it came to', () => {
    expect(transcriptOf('group', [sealed('gm'), reveal])).toStrictEqual([
      'Se revela la tirada reservada de Aldara (1d20 (trampa del cofre)): 4 (fallo)',
    ]);
  });

  test('a reveal of a roll made before the session says only what it came to, and is not taken for its own roll', () => {
    expect(transcriptOf('group', [reveal])).toStrictEqual([
      'Se revela una tirada reservada: 4 (fallo)',
    ]);
  });

  test('a reveal tells each roll apart', () => {
    const other = '60000000-0000-4000-8000-000000000006';
    const lines = [
      sealed('gm'),
      line(
        2,
        { kind: 'roll', rollId: other, spec: '1d6', purpose: '', sealed: true, hidden: 'gm' },
        { author: 'Beto' },
      ),
      line(3, { kind: 'roll_revealed', rollId: other, total: 5, success: null }),
    ];
    expect(transcriptOf('group', lines)).toStrictEqual([
      'Se revela la tirada reservada de Beto (1d6): 5',
    ]);
  });
});
