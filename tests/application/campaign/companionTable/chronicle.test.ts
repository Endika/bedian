import { describe, expect, test } from 'vitest';
import type { GmTurnAnswer } from '../../../../src/application/ai/GmGateway';
import {
  appendChronicle,
  CHRONICLE_LIMIT,
  type ChronicleEntry,
  chronicleOf,
  turnNotice,
} from '../../../../src/application/campaign/companionTable/chronicle';

const answer = (blocks: GmTurnAnswer['blocks'], refused = false): GmTurnAnswer => ({
  actor: 'ia',
  steps: 1,
  stop: 'done',
  blocks,
  refused,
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

describe('a refused answer', () => {
  const told = [{ kind: 'narration' as const, text: 'Ada mira.' }];

  test('is told as not valid, not as a silence the companion chose', () => {
    expect(chronicleOf('Ada', answer([], true))).toStrictEqual([
      { author: 'Ada', kind: 'narration', text: 'La respuesta de Ada no era válida.' },
    ]);
  });

  test('says the companion acted when tools ran but the words were not valid', () => {
    const acted = {
      ...answer([], true),
      tools: [{ id: 't', name: 'move', ok: true as const, data: {} }],
    };
    expect(chronicleOf('Ada', acted)).toStrictEqual([
      {
        author: 'Ada',
        kind: 'narration',
        text: 'Ada ha actuado, pero sus palabras no eran válidas.',
      },
    ]);
    expect(turnNotice('Ada', acted)).toBe('Ada ha actuado, pero sus palabras no eran válidas.');
  });

  test('what another step did tell is still told', () => {
    expect(chronicleOf('Ada', answer(told, true))).toStrictEqual([
      { author: 'Ada', kind: 'narration', text: 'Ada mira.' },
    ]);
  });
});

describe('turnNotice', () => {
  test('says the companion has finished', () => {
    expect(turnNotice('Ada', answer([]))).toBe('Ada ha terminado su turno.');
    expect(turnNotice('Ada', answer([{ kind: 'narration', text: 'x' }], true))).toBe(
      'Ada ha terminado su turno.',
    );
  });

  test('says when the answer was not valid and told nothing', () => {
    expect(turnNotice('Ada', answer([], true))).toBe('La respuesta de Ada no era válida.');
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
