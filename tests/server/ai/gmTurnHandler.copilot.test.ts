import { describe, expect, test } from 'vitest';
import type { GmTurnReply } from '../../../src/server/ai/gmTurnHandler';
import { T1, T2 } from '../board/boardFixtures';
import {
  BOARD,
  body,
  CAMPAIGN,
  GM,
  move,
  type Options,
  rollCall,
  say,
  setup,
} from './gmTurnHarness';

describe('a table with a copilot', () => {
  const copilot = (over: Partial<Options> = {}) =>
    setup({
      scene: { blocks: [], speakerIds: [T2], gmMode: 'copiloto' },
      ...over,
    });
  const proposed = (reply: GmTurnReply) => {
    if (!reply.ok || !('proposed' in reply)) throw new Error('expected a proposal');
    return reply;
  };

  test('keeps the narration and the calls as a proposal, with the names it mentions, and shows nothing', async () => {
    const { handler, proposals, boards, rolls } = copilot({
      steps: [
        {
          narration: [
            { kind: 'narration', text: 'La puerta cruje.' },
            { kind: 'speech', speakerId: T2, text: 'Alto.' },
          ],
          toolCalls: [move('m1', T1, 3, 1), rollCall('r1')],
        },
      ],
    });
    const reply = proposed(await handler(GM, body({ input: 'Ana abre la puerta.' })));
    expect(reply).toStrictEqual({
      ok: true,
      actor: 'ia',
      proposed: true,
      proposalId: proposals.kept[0]?.id,
      steps: 1,
      stop: 'done',
    });
    expect(proposals.kept).toHaveLength(1);
    expect(proposals.kept[0]).toMatchObject({
      campaignId: CAMPAIGN,
      boardId: BOARD,
      requestedBy: GM,
      input: 'Ana abre la puerta.',
      status: 'pending',
      blocks: [
        { kind: 'narration', text: 'La puerta cruje.' },
        { kind: 'speech', speakerId: T2, text: 'Alto.' },
      ],
      calls: [
        { id: 'm1', name: 'move_token', args: { tokenId: T1, x: 3, y: 1 } },
        { id: 'r1', name: 'request_roll' },
      ],
      names: { [T1]: 'Aldara', [T2]: 'Bran' },
    });
    expect(proposals.published).toHaveLength(0);
    expect(rolls.rows).toHaveLength(0);
    expect((await boards.load(BOARD))?.tokens.find((token) => token.id === T1)?.x).toBe(1);
  });

  test('keeps a rest as a proposal and rests nobody until the gm approves it', async () => {
    const { handler, proposals, rested } = copilot({
      steps: [
        {
          narration: say('Acampan junto al fuego.'),
          toolCalls: [{ id: 'z1', name: 'rest', arguments: { kind: 'long', day: 3 } }],
        },
      ],
    });
    proposed(await handler(GM, body()));
    expect(proposals.kept[0]?.calls).toStrictEqual([
      { id: 'z1', name: 'rest', args: { kind: 'long', day: 3 } },
    ]);
    expect(rested).toStrictEqual([]);
  });

  test('books and settles the spend of the call as any turn', async () => {
    const { handler, queries, inserted } = copilot({ steps: [{ narration: say('Hola.') }] });
    proposed(await handler(GM, body()));
    expect(queries).toHaveLength(1);
    expect(inserted).toHaveLength(1);
    expect(inserted[0]?.role).toBe('gm');
  });

  test('calls alone are a proposal', async () => {
    const { handler, proposals } = copilot({
      steps: [{ narration: [], toolCalls: [move('m1', T1, 3, 1)] }],
    });
    proposed(await handler(GM, body()));
    expect(proposals.kept[0]?.blocks).toStrictEqual([]);
  });

  test('a store that cannot keep it is unavailable', async () => {
    const { handler, proposals } = copilot({ steps: [{ narration: say('Hola.') }] });
    proposals.create = async () => ({ ok: false });
    expect(await handler(GM, body())).toStrictEqual({ ok: false, error: 'unavailable' });
  });

  test("a player cannot ask for one, and the board must be the campaign's", async () => {
    const { handler, proposals } = copilot();
    expect(await handler('u1', body())).toStrictEqual({ ok: false, error: 'not_found' });
    expect(proposals.kept).toHaveLength(0);
  });

  describe('a narration that the code refuses', () => {
    const spider = [
      { kind: 'narration', text: 'Una araña baja del techo.' },
      { kind: 'speech', speakerId: 'spider', text: 'Ssss.' },
    ];

    test('is asked for again once, and the proposal is the second answer alone', async () => {
      const { handler, requests, proposals, boards } = copilot({
        steps: [
          { narration: spider, toolCalls: [move('lost', T1, 3, 1), rollCall('lostroll')] },
          { narration: say('Aldara ataca.'), toolCalls: [move('kept', T1, 2, 1)] },
        ],
      });
      const reply = proposed(await handler(GM, body()));
      expect(requests).toHaveLength(2);
      expect(reply).toMatchObject({ steps: 2, stop: 'done' });
      expect(proposals.kept).toHaveLength(1);
      expect(proposals.kept[0]?.blocks).toStrictEqual([
        { kind: 'narration', text: 'Aldara ataca.' },
      ]);
      expect(proposals.kept[0]?.calls.map((call) => call.id)).toStrictEqual(['kept']);
      expect(boards.moves).toHaveLength(0);
    });

    test('goes back to the model with why, and with the calls that were not taken', async () => {
      const { handler, requests } = copilot({
        steps: [
          { narration: spider, toolCalls: [move('lost', T1, 3, 1)] },
          { narration: say('Hola.') },
        ],
      });
      proposed(await handler(GM, body()));
      expect(requests[0]?.context).toStrictEqual([]);
      const feedback = requests[1]?.context.at(-1)?.content ?? '';
      expect(feedback).toContain('Step 1:');
      expect(feedback).toContain('- narration refused:');
      expect(feedback).toContain('the tool calls of this step were not taken');
      expect(feedback).not.toContain('lost');
    });

    test('twice is invalid_reply after two calls to the model, both booked and settled', async () => {
      const lonely = [{ kind: 'speech', speakerId: 'nobody', text: 'Hola.' }];
      const { handler, requests, proposals, queries, inserted } = copilot({
        steps: [
          { narration: lonely, toolCalls: [move('a', T1, 3, 1)] },
          { narration: lonely, toolCalls: [move('b', T1, 3, 1)] },
          { narration: say('Never asked.') },
        ],
      });
      expect(await handler(GM, body())).toStrictEqual({ ok: false, error: 'invalid_reply' });
      expect(requests).toHaveLength(2);
      expect(queries).toHaveLength(2);
      expect(inserted).toHaveLength(2);
      expect(proposals.kept).toHaveLength(0);
    });

    test('twice is invalid_reply when what is told is not even a list', async () => {
      const { handler, requests } = copilot({
        steps: [{ narration: 'Hola.' }, { narration: 'Hola.' }],
      });
      expect(await handler(GM, body())).toStrictEqual({ ok: false, error: 'invalid_reply' });
      expect(requests).toHaveLength(2);
    });

    test('twice leaves out only what is wrong, and proposes the rest', async () => {
      const mixed = [
        { kind: 'narration', text: 'La araña baja.' },
        { kind: 'speech', speakerId: 'nobody', text: 'Hola.' },
        { kind: 'narration', text: 'Se detiene.' },
      ];
      const { handler, requests, proposals } = copilot({
        steps: [{ narration: mixed }, { narration: mixed }],
      });
      proposed(await handler(GM, body()));
      expect(requests).toHaveLength(2);
      expect(proposals.kept[0]?.blocks).toStrictEqual([
        { kind: 'narration', text: 'La araña baja.' },
        { kind: 'narration', text: 'Se detiene.' },
      ]);
    });
  });
});
