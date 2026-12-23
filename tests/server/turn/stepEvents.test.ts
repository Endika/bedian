import { describe, expect, test } from 'vitest';
import type { NarrationBlock } from '../../../src/server/ai/gmPorts';
import { eventsOf } from '../../../src/server/turn/stepEvents';
import type { StepActor } from '../../../src/server/turn/turnPorts';

const GM: StepActor = { kind: 'ai_gm' };
const T1 = 'a0000000-0000-4000-8000-000000000001';

describe('eventsOf', () => {
  test('keeps the order and makes narration from narration and speech from a voice with a name', () => {
    const blocks: NarrationBlock[] = [
      { kind: 'narration', text: 'La puerta cruje.' },
      { kind: 'speech', speakerId: T1, text: 'Quién va.' },
    ];
    expect(eventsOf(blocks, GM, { [T1]: 'Aldara' })).toStrictEqual([
      { actor: GM, kind: 'narration', body: { text: 'La puerta cruje.' } },
      { actor: GM, kind: 'speech', body: { tokenId: T1, name: 'Aldara', text: 'Quién va.' } },
    ]);
  });

  test('a narration is never given a voice, whatever the names say', () => {
    expect(
      eventsOf([{ kind: 'narration', text: 'Llueve.' }], GM, { undefined: 'X' }),
    ).toStrictEqual([{ actor: GM, kind: 'narration', body: { text: 'Llueve.' } }]);
  });
});
