import { describe, expect, test } from 'vitest';
import type { GmTurnAnswer } from '../../../../src/application/ai/GmGateway';
import {
  appendChronicle,
  CHRONICLE_LIMIT,
  type ChronicleEntry,
  chronicleOf,
} from '../../../../src/application/campaign/companionTable/chronicle';

const answer = (blocks: GmTurnAnswer['blocks']): GmTurnAnswer => ({
  actor: 'ia',
  steps: 1,
  stop: 'done',
  blocks,
  spoke: [],
  tools: [],
});

describe('chronicleOf', () => {
  test('keeps each block, in order, with who told it', () => {
    expect(
      chronicleOf(
        'Ada',
        answer([
          { kind: 'narration', text: 'Ada empuja la puerta.' },
          { kind: 'speech', speakerId: 't1', text: 'Está atrancada.' },
        ]),
      ),
    ).toStrictEqual([
      { author: 'Ada', kind: 'narration', text: 'Ada empuja la puerta.' },
      { author: 'Ada', kind: 'speech', text: 'Está atrancada.' },
    ]);
  });

  test('a turn that told nothing says so', () => {
    expect(chronicleOf('Ada', answer([]))).toStrictEqual([
      { author: 'Ada', kind: 'narration', text: 'Ada no dice nada en este turno.' },
    ]);
  });
});

describe('appendChronicle', () => {
  const entry = (n: number): ChronicleEntry => ({ author: 'Ada', kind: 'narration', text: `${n}` });

  test('adds at the end', () => {
    expect(appendChronicle([entry(1)], [entry(2), entry(3)])).toStrictEqual([
      entry(1),
      entry(2),
      entry(3),
    ]);
  });

  test('drops the oldest past the limit', () => {
    const full = Array.from({ length: CHRONICLE_LIMIT }, (_, n) => entry(n));
    const next = appendChronicle(full, [entry(100)]);
    expect(next).toHaveLength(CHRONICLE_LIMIT);
    expect(next[0]).toStrictEqual(entry(1));
    expect(next.at(-1)).toStrictEqual(entry(100));
  });
});
