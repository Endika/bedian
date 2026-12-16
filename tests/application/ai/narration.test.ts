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

  test('accepts no blocks at all', () => {
    expect(validateNarration([], SCENE)).toStrictEqual({ ok: true, blocks: [] });
  });

  test('keeps line breaks inside a text', () => {
    expect(validateNarration([{ kind: 'narration', text: 'a\nb' }], SCENE)).toStrictEqual({
      ok: true,
      blocks: [{ kind: 'narration', text: 'a\nb' }],
    });
  });

  test('refuses what is not a list', () => {
    for (const raw of [null, undefined, 'text', {}, 3]) {
      expect(validateNarration(raw, SCENE)).toStrictEqual({
        ok: false,
        error: 'narration must be a list of blocks',
      });
    }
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

  test('refuses a speaker that is not in the scene or not a string', () => {
    for (const speakerId of ['t-9', 7, undefined, null]) {
      expect(validateNarration([{ kind: 'speech', speakerId, text: 'x' }], SCENE)).toStrictEqual({
        ok: false,
        error: 'block 0: speaker is not in the scene',
      });
    }
    expect(validateNarration([{ kind: 'speech', speakerId: 't-1', text: 'x' }], [])).toStrictEqual({
      ok: false,
      error: 'block 0: speaker is not in the scene',
    });
  });

  test('turns a tab into a space and a CRLF or a lone CR into a new line before checking', () => {
    expect(validateNarration([{ kind: 'narration', text: 'a\tb\r\nc\rd' }], SCENE)).toStrictEqual({
      ok: true,
      blocks: [{ kind: 'narration', text: 'a b\nc\nd' }],
    });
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

  test('no blocks, no bubbles', () => {
    expect(spokeEvents([])).toStrictEqual([]);
    expect(spokeEvents([{ kind: 'narration', text: 'x' }])).toStrictEqual([]);
  });
});
