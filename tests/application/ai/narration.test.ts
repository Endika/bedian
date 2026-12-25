import { describe, expect, test } from 'vitest';
import {
  MAX_BLOCKS,
  MAX_NARRATION_LENGTH,
  MAX_SPEECH_LENGTH,
  type NarrationBlock,
  spokeEvents,
  validateNarration,
} from '../../../src/application/ai/narration';

const SCENE = ['t-1', 't-2'];

describe('validating narration', () => {
  test('accepts narration and speech and trims their text', () => {
    expect(
      validateNarration(
        [
          { kind: 'narration', text: '  The door creaks.  ' },
          { kind: 'speech', speakerId: 't-2', text: '\n Who goes there? ' },
        ],
        SCENE,
      ),
    ).toStrictEqual({
      ok: true,
      blocks: [
        { kind: 'narration', text: 'The door creaks.' },
        { kind: 'speech', speakerId: 't-2', text: 'Who goes there?' },
      ],
    });
  });

  test('the number of blocks is capped', () => {
    const block = { kind: 'narration', text: 'x' };
    expect(validateNarration(Array(MAX_BLOCKS).fill(block), SCENE).ok).toBe(true);
    expect(validateNarration(Array(MAX_BLOCKS + 1).fill(block), SCENE)).toStrictEqual({
      ok: false,
      error: 'at most 40 blocks',
    });
  });

  test('refuses blocks that are not objects', () => {
    for (const block of [null, 'x', 4, ['narration']]) {
      expect(validateNarration([block], SCENE)).toStrictEqual({
        ok: false,
        error: 'block 0: must be an object',
      });
    }
  });

  test('refuses an unknown kind and says which block', () => {
    expect(
      validateNarration(
        [
          { kind: 'narration', text: 'ok' },
          { kind: 'thought', text: 'x' },
        ],
        SCENE,
      ),
    ).toStrictEqual({ ok: false, error: 'block 1: unknown kind' });
    expect(validateNarration([{ text: 'x' }], SCENE)).toStrictEqual({
      ok: false,
      error: 'block 0: unknown kind',
    });
  });

  test('refuses extra fields on both kinds', () => {
    expect(validateNarration([{ kind: 'narration', text: 'x', mood: 'sad' }], SCENE)).toStrictEqual(
      {
        ok: false,
        error: 'block 0: unexpected field',
      },
    );
    expect(
      validateNarration([{ kind: 'narration', speakerId: 't-1', text: 'x' }], SCENE),
    ).toStrictEqual({ ok: false, error: 'block 0: unexpected field' });
    expect(
      validateNarration([{ kind: 'speech', speakerId: 't-1', text: 'x', mood: 'sad' }], SCENE),
    ).toStrictEqual({ ok: false, error: 'block 0: unexpected field' });
  });

  test('turns a tab into a space and a CRLF or a lone CR into a new line before checking', () => {
    expect(validateNarration([{ kind: 'narration', text: 'a\tb\r\nc\rd' }], SCENE)).toStrictEqual({
      ok: true,
      blocks: [{ kind: 'narration', text: 'a b\nc\nd' }],
    });
  });

  test('drops the soft hyphens, which a word is written with and nobody sees', () => {
    expect(validateNarration([{ kind: 'narration', text: 'asin\u00ADte' }], SCENE)).toStrictEqual({
      ok: true,
      blocks: [{ kind: 'narration', text: 'asinte' }],
    });
  });

  test('refuses a text that names a tool', () => {
    const text = 'Sorne necesita lanzarlo con cast_spell.';
    const refused = {
      ok: false,
      error:
        'block 0: it names a tool: tell only what happens in the story, and call the tool instead of telling of it',
    };
    expect(validateNarration([{ kind: 'narration', text }], SCENE)).toStrictEqual(refused);
    expect(validateNarration([{ kind: 'speech', speakerId: SCENE[0], text }], SCENE)).toStrictEqual(
      refused,
    );
  });

  test.each(['Llega hasta la columna 4.', 'Fila 13: nadie.', 'Se para en la casilla 4,13.'])(
    'refuses a text that names a cell by its numbers: %s',
    (text) => {
      const refused = {
        ok: false,
        error:
          'block 0: it names a cell of the board by its numbers: say instead how far something is or what it is next to',
      };
      expect(validateNarration([{ kind: 'narration', text }], SCENE)).toStrictEqual(refused);
      expect(
        validateNarration([{ kind: 'speech', speakerId: SCENE[0], text }], SCENE),
      ).toStrictEqual(refused);
    },
  );

  test('takes a column that is one of the story', () => {
    const text = 'Se esconde tras la columna de mármol, en la fila de los 12 bancos.';
    expect(validateNarration([{ kind: 'narration', text }], SCENE)).toMatchObject({ ok: true });
  });

  test('refuses empty, blank, non-string and unclean text', () => {
    for (const text of ['', '   \n ', 4, undefined, 'a\u0000b', 'a\nb\u0000', 'a‮b', '\ud800']) {
      expect(validateNarration([{ kind: 'narration', text }], SCENE)).toStrictEqual({
        ok: false,
        error: 'block 0: text must be 1 to 2000 clean characters',
      });
      expect(validateNarration([{ kind: 'speech', speakerId: 't-1', text }], SCENE)).toStrictEqual({
        ok: false,
        error: 'block 0: text must be 1 to 400 clean characters',
      });
    }
  });

  test('narration may be 2000 characters and speech 400, measured after trimming', () => {
    const narration = (length: number) => [{ kind: 'narration', text: ` ${'a'.repeat(length)} ` }];
    const speech = (length: number) => [
      { kind: 'speech', speakerId: 't-1', text: ` ${'a'.repeat(length)} ` },
    ];
    expect(validateNarration(narration(MAX_NARRATION_LENGTH), SCENE).ok).toBe(true);
    expect(validateNarration(narration(MAX_NARRATION_LENGTH + 1), SCENE).ok).toBe(false);
    expect(validateNarration(speech(MAX_SPEECH_LENGTH), SCENE).ok).toBe(true);
    expect(validateNarration(speech(MAX_SPEECH_LENGTH + 1), SCENE).ok).toBe(false);
  });
});

describe('the bubbles', () => {
  test('one Spoke per speech block, in order, and none for narration', () => {
    const blocks: NarrationBlock[] = [
      { kind: 'narration', text: 'Night falls.' },
      { kind: 'speech', speakerId: 't-2', text: 'Halt!' },
      { kind: 'speech', speakerId: 't-1', text: 'Easy.' },
    ];
    expect(spokeEvents(blocks)).toStrictEqual([
      { type: 'Spoke', speakerId: 't-2', text: 'Halt!' },
      { type: 'Spoke', speakerId: 't-1', text: 'Easy.' },
    ]);
  });
});
