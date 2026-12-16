import { describe, expect, test } from 'vitest';
import { readNarration } from '../../../src/infrastructure/ai/narrationReply';

const narration = { kind: 'narration', text: 'Brunhilda suspira.' };
const speech = { kind: 'speech', speakerId: 'tok-1', text: 'Ya os lo dije.' };
const list = JSON.stringify([narration, speech]);

const companion = (text: string) => readNarration(text, 'companion');
const prose = (text: string) => ({ narration: [{ kind: 'narration', text }], read: 'prose' });
const refused = { narration: expect.any(String), read: 'refused:unparsed' };

describe('a companion', () => {
  test('is read as a JSON list when the text is one', () => {
    expect(companion(list)).toStrictEqual({ narration: [narration, speech], read: 'json' });
    expect(companion(`  ${list}\n`).read).toBe('json');
  });

  test('says nothing with no text or an empty list, which it chose', () => {
    expect(companion('')).toStrictEqual({ narration: [], read: 'empty' });
    expect(companion(' \n\t ')).toStrictEqual({ narration: [], read: 'empty' });
    expect(companion('[]')).toStrictEqual({ narration: [], read: 'json' });
    expect(companion('```json\n[]\n```')).toStrictEqual({ narration: [], read: 'fence' });
  });

  test('may fence its list, with or without the language', () => {
    expect(companion(`\`\`\`json\n${list}\n\`\`\``)).toStrictEqual({
      narration: [narration, speech],
      read: 'fence',
    });
    expect(companion(`\`\`\`\n${list}\n\`\`\``).read).toBe('fence');
  });

  test('may send one block, fenced or not, which is a list of one', () => {
    const lone = JSON.stringify(speech);
    expect(companion(lone)).toStrictEqual({ narration: [speech], read: 'object' });
    expect(companion(`\`\`\`json\n${lone}\n\`\`\``)).toStrictEqual({
      narration: [speech],
      read: 'object',
    });
  });

  test('may write words around its list, which are left out and logged as such', () => {
    expect(companion(`Voy a hablar.\n${list}\nEso es todo.`)).toStrictEqual({
      narration: [narration, speech],
      read: 'slice+rest',
    });
    expect(companion(`Voy a hablar.\n\`\`\`json\n${list}\n\`\`\`\nFin.`).read).toBe('slice+rest');
    expect(companion(`${list}\nNota: [sic]`)).toStrictEqual({
      narration: [narration, speech],
      read: 'slice+rest',
    });
  });

  test('keeps every list it sends, in order, and is a plain slice when only blanks are left', () => {
    expect(companion(`[${JSON.stringify(narration)}][${JSON.stringify(speech)}]`)).toStrictEqual({
      narration: [narration, speech],
      read: 'slice',
    });
    expect(
      companion(`[${JSON.stringify(narration)}]\n\n  ${JSON.stringify(speech)} \n`),
    ).toStrictEqual({ narration: [narration, speech], read: 'slice' });
    expect(
      companion(`Uno: [${JSON.stringify(narration)}] Dos: [${JSON.stringify(speech)}]`),
    ).toStrictEqual({ narration: [narration, speech], read: 'slice+rest' });
  });

  test('skips an empty list, which is no blocks, and logs it as left out', () => {
    expect(companion(`${list} []`)).toStrictEqual({
      narration: [narration, speech],
      read: 'slice+rest',
    });
  });

  test('skips a list that mixes a block with what is not one, and refuses it if nothing else is', () => {
    expect(companion(`Digo [${JSON.stringify(narration)}, 1]`)).toStrictEqual(refused);
    expect(companion(`Digo [1, ${JSON.stringify(narration)}]`)).toStrictEqual(refused);
  });

  test('reads text that is not JSON as prose, not as JSON of another kind', () => {
    expect(companion('Brunhilda mira.')).toStrictEqual(prose('Brunhilda mira.'));
  });

  test('a list that never closes refuses the lot, so no part is shown as the whole', () => {
    expect(companion(`${list}\n[{"kind":"narration","text":"cor`)).toStrictEqual(refused);
  });

  test('a quote in the words before the list opens no string', () => {
    expect(companion(`Dijo "hola ${list}`)).toStrictEqual({
      narration: [narration, speech],
      read: 'slice+rest',
    });
  });

  test('reads a long text in one pass, not once per bracket', () => {
    const nested = `Ada: ${'['.repeat(10_000)}${']'.repeat(10_000)}`;
    const started = performance.now();
    expect(companion(nested).read).toBe('prose');
    expect(performance.now() - started).toBeLessThan(500);
  });

  test('skips the brackets before its list that are no blocks', () => {
    expect(companion(`Tiro [1d20]:\n${list}`)).toStrictEqual({
      narration: [narration, speech],
      read: 'slice+rest',
    });
    expect(
      companion(`Tiro [2, 3] y [{"a":1}]:\n${JSON.stringify([narration])}`).narration,
    ).toStrictEqual([narration]);
  });

  test('reads a block in the middle of a text', () => {
    expect(companion(`Digo esto: ${JSON.stringify(speech)} y listo.`)).toStrictEqual({
      narration: [speech],
      read: 'slice+rest',
    });
  });

  test('looks at strings, so a bracket or a quote inside one closes nothing', () => {
    const tricky = { kind: 'speech', speakerId: 't', text: 'Cierra ] y } y \\" así [' };
    expect(companion(`Antes ${JSON.stringify([tricky])} después`)).toStrictEqual({
      narration: [tricky],
      read: 'slice+rest',
    });
    expect(companion('Antes [{"kind":"narration","text":"a\\\\"}] y "x" después').read).toBe(
      'slice+rest',
    );
  });

  test('is prose, that is narration, when there is no JSON in the text', () => {
    expect(companion('  Brunhilda se acerca a la puerta.\n')).toStrictEqual(
      prose('Brunhilda se acerca a la puerta.'),
    );
    expect(companion('Abro el cofre [] vacío.')).toStrictEqual(prose('Abro el cofre [] vacío.'));
    expect(companion('Ana mira la casilla [2] del mapa.')).toStrictEqual(
      prose('Ana mira la casilla [2] del mapa.'),
    );
    expect(companion('Suspira [muy hondo] y calla.')).toStrictEqual(
      prose('Suspira [muy hondo] y calla.'),
    );
    expect(companion('Dice ] y se va')).toStrictEqual(prose('Dice ] y se va'));
    expect(companion('Abre [ y no cierra')).toStrictEqual(prose('Abre [ y no cierra'));
  });

  test('keeps prose with an empty list around it as prose, never as a silence', () => {
    expect(companion('Mira el cofre.\n[]')).toStrictEqual(prose('Mira el cofre.\n[]'));
  });

  test('is refused, not shown, when the text looks like blocks and cannot be read as them', () => {
    expect(companion('[{"kind":"narration","text":"Abre la pu')).toStrictEqual(refused);
    expect(companion(`${list.slice(0, -2)}`)).toStrictEqual(refused);
    expect(companion('Digo [{"kind":"speech","text":"a"}, {"kind":')).toStrictEqual(refused);
    expect(companion('{"kind":"speech","text":"cortado')).toStrictEqual(refused);
    expect(companion('Hace {algo raro} aquí.')).toStrictEqual(refused);
    expect(companion('"kind": "speech", sin llaves')).toStrictEqual(refused);
    expect(companion('Mira [ y luego {"kind":"narration","text":"x"}')).toStrictEqual(refused);
  });

  test('is refused when the whole reply is JSON that is neither a list nor a block', () => {
    for (const text of ['null', '42', '"hola"', 'true', '{"a":1}'])
      expect(companion(text)).toStrictEqual({ narration: text, read: 'refused:unparsed' });
  });

  test('hands a JSON list that is no blocks to the validation', () => {
    expect(companion('[1, 2]')).toStrictEqual({ narration: [1, 2], read: 'json' });
  });
});

describe('the game master', () => {
  const gm = (text: string) => readNarration(text, 'gm');

  test('is read as a JSON value only, which the validation judges', () => {
    expect(gm(list)).toStrictEqual({ narration: [narration, speech], read: 'json' });
    expect(gm(' [] ')).toStrictEqual({ narration: [], read: 'json' });
    expect(gm('')).toStrictEqual({ narration: [], read: 'empty' });
    expect(gm('{"kind":"narration"}')).toStrictEqual({
      narration: { kind: 'narration' },
      read: 'json',
    });
  });

  test('never has prose, a fence or words around its list taken for narration', () => {
    for (const text of [
      'Voy a decir algo en inglés.',
      `\`\`\`json\n${list}\n\`\`\``,
      `Nota privada: el cofre es una trampa.\n${list}`,
    ]) {
      expect(gm(text)).toStrictEqual({ narration: text, read: 'refused:not_json' });
    }
  });
});
