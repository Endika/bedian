import { describe, expect, test } from 'vitest';
import { validateNarration } from '../../../src/application/ai/narration';
import { validateCompanionNarration } from '../../../src/server/ai/companionNarration';

const OWN = 'a0000000-0000-4000-8000-000000000001';
const OTHER = 'a0000000-0000-4000-8000-000000000002';
const check = (raw: unknown) => validateCompanionNarration(raw, OWN, validateNarration);

describe('the narration of a companion', () => {
  test('may be speech by its own token, and nothing at all', () => {
    expect(check([{ kind: 'speech', speakerId: OWN, text: 'Follow me.' }])).toStrictEqual({
      ok: true,
      blocks: [{ kind: 'speech', speakerId: OWN, text: 'Follow me.' }],
    });
    expect(check([])).toStrictEqual({ ok: true, blocks: [] });
  });

  test('is refused when somebody else speaks, though the scene knows them', () => {
    expect(check([{ kind: 'speech', speakerId: OTHER, text: 'Hi' }])).toStrictEqual({
      ok: false,
      error: 'block 0: speaker is not in the scene',
    });
  });

  test('is refused when a block narrates, naming the first one that does', () => {
    expect(
      check([
        { kind: 'speech', speakerId: OWN, text: 'Hi' },
        { kind: 'narration', text: 'The door opens.' },
        { kind: 'narration', text: 'And more.' },
      ]),
    ).toStrictEqual({ ok: false, error: 'block 1: a companion may only speak, not narrate' });
  });

  test('keeps the refusals of the scene validator', () => {
    expect(check('nope')).toStrictEqual({ ok: false, error: 'narration must be a list of blocks' });
  });
});
