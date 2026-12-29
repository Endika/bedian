import { describe, expect, test } from 'vitest';
import type { BoardToken } from '../../../src/domain/board/BoardToken';
import type { GiveAward } from '../../../src/server/ai/award';
import {
  DEFAULT_TURN_LIMITS,
  playGmTurn,
  proposeGmTurn,
} from '../../../src/server/ai/gmTurnHandler';
import { fail, succeed } from '../../../src/server/ai/toolResult';
import { FOE, HIDDEN_FOE, T1, T2 } from '../board/boardFixtures';
import { BOARD, CAMPAIGN, GM, move, ok, rollCall, type Step, say, setup } from './gmTurnHarness';

describe('the turns without the check of the request', () => {
  const scene = { blocks: [], speakerIds: ['npc-1'] };
  const context = (extra: object = {}) => ({
    userId: 'someone-else',
    campaignId: CAMPAIGN,
    boardId: BOARD,
    input: 'The party enters.',
    limits: { ...DEFAULT_TURN_LIMITS, estimateMicrousd: 100 },
    ...extra,
  });

  test('play a turn for anyone, without asking the access or the scene', async () => {
    const { deps, requests, queries, loads, boards } = setup({
      steps: [{ narration: say('Hola.'), toolCalls: [move('m1', T1, 3, 1)] }, {}],
    });
    const reply = await playGmTurn(deps, context(), scene);
    expect(reply).toMatchObject({ ok: true, actor: 'ia', steps: 2, stop: 'done' });
    expect(loads).toHaveLength(0);
    expect(queries).toStrictEqual([{ userId: 'someone-else' }, { userId: 'someone-else' }]);
    expect(requests[0]?.role).toBe('gm');
    expect(boards.moves).toHaveLength(0);
    expect(reply).toMatchObject({ tools: [{ id: 'm1', ok: false }] });
  });

  test('play a turn within the limits of the context, not those of the deps', async () => {
    const { deps, requests } = setup({
      steps: (index) => ({ narration: say(`Step ${index}`), toolCalls: [rollCall(`r${index}`)] }),
    });
    const reply = await playGmTurn(
      deps,
      context({ limits: { ...deps.limits, maxSteps: 1 } }),
      scene,
    );
    expect(reply).toMatchObject({ steps: 1, stop: 'max_steps' });
    expect(requests).toHaveLength(1);
  });

  test('play a turn that only lets the speakers of the scene talk', async () => {
    const { deps, requests } = setup({
      steps: [
        { narration: [{ kind: 'speech', speakerId: 'nobody', text: 'Hi' }] },
        { narration: say('Fine.') },
      ],
    });
    const reply = await playGmTurn(deps, context(), scene);
    expect(reply).toMatchObject({ ok: true, steps: 2 });
    expect(requests).toHaveLength(2);
  });

  describe('that reveal a token and speak for it in the same answer', () => {
    const speech = [{ kind: 'speech' as const, speakerId: HIDDEN_FOE, text: '¿Quién va?' }];
    const reveal = { id: 'v1', name: 'reveal', arguments: { tokenId: HIDDEN_FOE } };
    const turn = (
      hiddenSpeakerIds: string[] | undefined,
      calls: (typeof reveal)[],
      userId = GM,
    ) => {
      const { deps } = setup({
        steps: [{ narration: speech, toolCalls: calls }, { narration: say('Fin.') }],
      });
      return playGmTurn(deps, context({ userId }), {
        ...scene,
        ...(hiddenSpeakerIds && { hiddenSpeakerIds }),
      });
    };
    const spoken = async (reply: ReturnType<typeof turn>) =>
      ok(await reply).blocks.some(({ kind }) => kind === 'speech');

    test('are heard when the token may speak', async () => {
      expect(await spoken(turn([HIDDEN_FOE], [reveal]))).toBe(true);
    });

    test('are not when it cannot speak, or was not revealed', async () => {
      expect(await spoken(turn([T2], [reveal]))).toBe(false);
      expect(await spoken(turn(undefined, [reveal]))).toBe(false);
      expect(await spoken(turn([HIDDEN_FOE], []))).toBe(false);
      expect(await spoken(turn([HIDDEN_FOE], [reveal], 'someone-else'))).toBe(false);
      const moved = {
        id: 'm1',
        name: 'move_token',
        arguments: { tokenId: HIDDEN_FOE, x: 5, y: 5 },
      };
      expect(await spoken(turn([HIDDEN_FOE], [moved as never]))).toBe(false);
    });
  });

  test('are said to be done, when the narration is refused, only if one of them was', async () => {
    const give = (id: string, name: string) => ({
      id,
      name: 'give_item',
      arguments: { characterId: 'c1', name },
    });
    const feedbackOf = async (...names: string[]) => {
      const { deps, requests } = setup({
        steps: [
          { narration: 'x', toolCalls: names.map((name, index) => give(`g${index}`, name)) },
          { narration: say('Fin.') },
        ],
      });
      const award: GiveAward = async (_context, call) =>
        call.args.name === 'Llave' ? succeed(call, {}) : fail(call, 'unavailable');
      await playGmTurn({ ...deps, award }, context(), scene);
      return requests[1]?.context.at(-1)?.content ?? '';
    };
    const done = 'the calls of this step that went well are done';
    expect(await feedbackOf('Cuerda', 'Llave')).toContain(done);
    expect(await feedbackOf('Cuerda')).not.toContain(done);
  });

  describe('that are all refused', () => {
    const astray = move('m1', T1, 99, 99);
    const enters = say('Ana entra en la cripta.');
    const playing = async (wrote: string | undefined, steps: readonly Step[]) => {
      const { deps, requests } = setup({ steps });
      const reply = await playGmTurn(deps, context({ userId: GM, wrote }), scene);
      return { blocks: ok(reply).blocks, requests };
    };

    test('leave nothing to tell: the deed is asked for once more', async () => {
      const { blocks, requests } = await playing('Entro en la cripta.', [
        { toolCalls: [astray] },
        { narration: enters },
        { toolCalls: [move('m2', T1, 3, 1)] },
        { narration: say('Ana da un paso.') },
      ]);
      expect(JSON.stringify(requests[2])).toContain(
        '- nothing was done: every call was refused, so nothing that the answer tells has happened',
      );
      expect(blocks).toStrictEqual(say('Ana da un paso.'));
    });

    test('are asked for only once', async () => {
      const steps = [{ toolCalls: [astray] }, { narration: enters }, { narration: enters }];
      expect((await playing('Entro en la cripta.', steps)).requests).toHaveLength(3);
    });

    test.each([
      ['a question', '¿Puedo entrar?'],
      ['nobody', undefined],
    ])('are let be when they answer %s', async (_who, wrote) => {
      const steps = [{ toolCalls: [astray] }, { narration: enters }];
      expect((await playing(wrote, steps)).requests).toHaveLength(2);
    });

    test('are let be when another call went well', async () => {
      const steps = [{ toolCalls: [astray, move('m2', T1, 3, 1)] }, { narration: enters }];
      expect((await playing('Entro en la cripta.', steps)).requests).toHaveLength(2);
    });
  });

  describe('that change what the party sees', () => {
    const CRYPT = 'b0000000-0000-4000-8000-0000000000c1';
    const travels = (id: string) => ({
      id,
      name: 'go_to_place',
      arguments: { placeId: 'e0000000-0000-4000-8000-0000000000e1', leaveBy: 'inside' },
    });
    const block = (content: string) => ({ kind: 'scene' as const, content, cacheable: false });
    const yard = { blocks: [block('yard')], speakerIds: ['npc-1'], names: { [T1]: 'Ana' } };
    const crypt = { blocks: [block('crypt')], speakerIds: ['npc-2'], names: { [T1]: 'Eva' } };

    const playing = async (
      steps: Step[],
      reload: (at: string) => Promise<typeof crypt | null> = async () => crypt,
    ) => {
      const { deps, requests } = setup({ steps });
      const from: string[] = [];
      const read: string[] = [];
      const reply = await playGmTurn(
        {
          ...deps,
          travel: async (_user, _campaign, at) => {
            from.push(at);
            return { ok: true, boardId: CRYPT, created: true, moved: 1 };
          },
        },
        context({
          userId: GM,
          reload: (at: string) => {
            read.push(at);
            return reload(at);
          },
        }),
        yard,
      );
      const seen = requests.map(({ context: [first] }) => first?.content);
      return { reply: ok(reply), from, read, seen, requests };
    };
    const spoken = [{ kind: 'speech', speakerId: 'npc-2', text: 'Alto.' }];

    test('read the place they arrive at, act on its board and let its people speak', async () => {
      const { reply, from, read, seen } = await playing([
        { toolCalls: [travels('g1'), travels('g2')] },
        { toolCalls: [rollCall('r1')] },
        { narration: spoken },
      ]);
      expect(seen).toStrictEqual(['yard', 'crypt', 'crypt']);
      expect(from).toStrictEqual([BOARD, CRYPT]);
      expect(read).toStrictEqual([CRYPT]);
      expect(reply.blocks).toStrictEqual(spoken);
    });

    test('read the scene again after a walk, and not after one refused', async () => {
      const walked = await playing([
        { toolCalls: [move('m1', T1, 3, 1)] },
        { narration: say('Vais.') },
      ]);
      expect([walked.read, walked.seen]).toStrictEqual([[BOARD], ['yard', 'crypt']]);
      const refused = await playing([{ toolCalls: [move('m1', T1, 99, 1)] }, {}]);
      expect([refused.read, refused.seen]).toStrictEqual([[], ['yard', 'yard']]);
    });

    test('names the tokens as the new scene does', async () => {
      const { requests } = await playing([
        { toolCalls: [move('m1', T1, 3, 1)] },
        { toolCalls: [move('m2', T1, 2, 1)] },
        {},
      ]);
      expect(requests[2]?.context.at(-1)?.content).toContain('m2 move_token (tokenId is "Eva")');
    });

    test.each([
      ['is not there', async () => null],
      ['cannot be read', async () => Promise.reject(new Error('down'))],
    ])('go on with the old scene when the new one %s', async (_name, reload) => {
      const steps = [{ toolCalls: [move('m1', T1, 3, 1)] }, { narration: say('Vais.') }];
      const { reply, seen } = await playing(steps, reload);
      expect(seen).toStrictEqual(['yard', 'yard']);
      expect(reply.blocks).toStrictEqual(say('Vais.'));
    });

    test('go on without anybody to read it', async () => {
      const { deps, requests } = setup({ steps: [{ toolCalls: [move('m1', T1, 3, 1)] }, {}] });
      await playGmTurn(deps, context({ userId: GM }), yard);
      expect(requests[1]?.context[0]?.content).toBe('yard');
    });
  });

  test('hand over the same thing once, however many times they ask for it', async () => {
    const give = (id: string, name: string) => ({
      id,
      name: 'give_item',
      arguments: { characterId: 'c1', name },
    });
    const { deps, requests } = setup({
      steps: [
        { narration: 'x', toolCalls: [give('g1', 'Llave'), give('g2', 'Cuerda')] },
        { toolCalls: [give('g3', 'Llave')] },
        { narration: say('Fin.') },
      ],
    });
    const given: unknown[] = [];
    const award: GiveAward = async (_context, call) => {
      given.push(call.args.name);
      return succeed(call, {});
    };
    await playGmTurn({ ...deps, award }, context(), scene);
    expect(given).toStrictEqual(['Llave', 'Cuerda']);
    expect(requests[2]?.context.at(-1)?.content).toContain(
      '- g3 give_item: error already_done {} (this same call went well before in this turn: never send it again)',
    );
  });

  test('may ask again for what was refused', async () => {
    const give = { id: 'g1', name: 'give_item', arguments: { characterId: 'c1', name: 'Llave' } };
    const { deps } = setup({ steps: [{ toolCalls: [give] }, { toolCalls: [give] }] });
    let asked = 0;
    const award: GiveAward = async (_context, call) => {
      asked += 1;
      return fail(call, 'unavailable');
    };
    await playGmTurn({ ...deps, award }, context(), scene);
    expect(asked).toBe(2);
  });

  describe('that bring somebody into sight and speak for them', () => {
    const spoken = async (unseenSpeakerIds: string[] | undefined, appears?: string) => {
      const { deps, boards } = setup({
        steps: [
          { toolCalls: [{ id: 'm1', name: 'move_token', arguments: { tokenId: T1, x: 2, y: 1 } }] },
          { narration: [{ kind: 'speech', speakerId: T2, text: 'Buenas tardes.' }] },
          { narration: say('Fin.') },
        ],
      });
      let walked = false;
      const load = boards.load.bind(boards);
      boards.load = async (id) => {
        const loaded = await load(id);
        const shown = (token: BoardToken) =>
          token.id === T1
            ? token
            : {
                ...token,
                side: 'neutral' as const,
                visibleToParty: walked && token.id === appears,
              };
        return loaded && { ...loaded, tokens: loaded.tokens.map(shown) };
      };
      const move: typeof deps.move = async (...asked) => {
        walked = true;
        return deps.move(...asked);
      };
      const reply = await playGmTurn({ ...deps, move }, context({ userId: GM }), {
        ...scene,
        ...(unseenSpeakerIds && { unseenSpeakerIds }),
      });
      return ok(reply).blocks.some(({ kind }) => kind === 'speech');
    };

    test('are heard when the one who appears may speak', async () => {
      expect(await spoken(['npc-9', T2], T2)).toBe(true);
    });

    test('are not when it cannot speak, or is not in sight yet', async () => {
      expect(await spoken(['npc-9'], T2)).toBe(false);
      expect(await spoken(undefined, T2)).toBe(false);
      expect(await spoken([T2])).toBe(false);
      expect(await spoken([T2], FOE)).toBe(false);
    });
  });

  describe('that bring somebody in and speak for them', () => {
    const NEW = 'a9000000-0000-4000-8000-000000000001';
    const spoken = async (speaks: boolean, name = 'spawn_token') => {
      const { deps } = setup({
        steps: [
          {
            narration: [{ kind: 'speech' as const, speakerId: NEW, text: '¡No me hagáis daño!' }],
            toolCalls: [
              {
                id: 'n1',
                name,
                arguments: { side: 'foe', label: 'Rufo', creature: 'Bandido', x: 5, y: 5 },
              },
            ],
          },
          { narration: say('Fin.') },
        ],
      });
      const reply = await playGmTurn(
        {
          ...deps,
          creatureCalled: async () => ({ id: 'bandit', sizes: ['medium'], speaks }),
          placeMany: async () => ({ ok: true, version: 2, tokenIds: [NEW], tokens: [] }),
        },
        context(),
        scene,
      );
      return ok(reply).blocks.some(({ kind }) => kind === 'speech');
    };

    test('are heard when they can speak, and only once they are there', async () => {
      expect(await spoken(true)).toBe(true);
      expect(await spoken(false)).toBe(false);
      expect(await spoken(true, 'dance')).toBe(false);
    });
  });

  test('tell the model who its calls were about, by the names of the scene', async () => {
    const { deps, requests } = setup({
      steps: [
        {
          toolCalls: [
            { id: 'a', name: 'attack', arguments: { tokenId: T1, targetId: T2, entry: 'Golpe' } },
            { id: 's', name: 'force_save', arguments: { tokenId: T1, targetIds: [T2, 'x', T1] } },
            { id: 'n', name: 'dance', arguments: null },
          ],
        },
        { narration: say('Fin.') },
      ],
    });
    await playGmTurn(deps, context(), { ...scene, names: { [T1]: 'Aldara', [T2]: 'El "Tuerto"' } });
    const told = requests[1]?.context.at(-1)?.content.split('\n').slice(2);
    expect(told?.map((line) => line.split(': error')[0])).toStrictEqual([
      '- a attack (tokenId is "Aldara", targetId is "El \\"Tuerto\\"")',
      '- s unknown tool (tokenId is "Aldara", targetIds is "El \\"Tuerto\\"" and "Aldara")',
      '- n unknown tool',
    ]);
  });

  const GALLERY =
    'El pasaje desemboca en una galería larga y estrecha con doce hornacinas talladas, cada una con su vela.';

  test('play keeps every narration block of the last answer, in order', async () => {
    const { deps, logs } = setup({
      steps: [
        {
          narration: [
            { kind: 'narration', text: 'Primera.' },
            { kind: 'speech', speakerId: 'npc-1', text: 'Alto.' },
            { kind: 'narration', text: '¿Qué hacéis?' },
          ],
        },
      ],
    });
    const reply = ok(await playGmTurn(deps, context(), scene));
    expect(reply.blocks).toStrictEqual([
      { kind: 'narration', text: 'Primera.' },
      { kind: 'speech', speakerId: 'npc-1', text: 'Alto.' },
      { kind: 'narration', text: '¿Qué hacéis?' },
    ]);
    expect(reply.spoke).toStrictEqual([{ type: 'Spoke', speakerId: 'npc-1', text: 'Alto.' }]);
    expect(logs).toStrictEqual([]);
  });

  test('play drops a narration that repeats the lines the table read, and logs it', async () => {
    const { deps, logs } = setup({
      steps: [{ narration: [...say(GALLERY), ...say('¿Qué hacéis?')] }],
    });
    const reply = ok(await playGmTurn(deps, context({ earlier: [GALLERY] }), scene));
    expect(reply.blocks).toStrictEqual([{ kind: 'narration', text: '¿Qué hacéis?' }]);
    expect(logs).toStrictEqual(['narration_repeat_dropped']);
  });

  test('an answer that only repeats the table is asked for again, once', async () => {
    const { deps, requests } = setup({
      steps: [{ narration: say(GALLERY) }, { narration: say('El goblin levanta el escudo.') }],
    });
    const reply = ok(await playGmTurn(deps, context({ earlier: [GALLERY] }), scene));
    expect(reply).toMatchObject({ steps: 2, stop: 'done' });
    expect(reply.blocks).toStrictEqual(say('El goblin levanta el escudo.'));
    expect(JSON.stringify(requests[1])).toContain(
      'Step 1:\\n- narration refused: the table has read that already. Look at the scene again and tell what comes of what the player has just said, with the calls it needs.',
    );
  });

  test('a table is never left without an answer: said twice again, the last one stays', async () => {
    const { deps, requests } = setup({
      steps: [{ narration: say(GALLERY) }, { narration: [...say(GALLERY), ...say(GALLERY)] }],
    });
    const reply = ok(await playGmTurn(deps, context({ earlier: [GALLERY] }), scene));
    expect(requests).toHaveLength(2);
    expect(reply.blocks).toStrictEqual(say(GALLERY));
    expect(reply.spoke).toStrictEqual([]);
  });

  test('an answer that repeats the table but does something, or speaks, is not asked for again', async () => {
    const acts = setup({
      steps: [{ narration: say(GALLERY), toolCalls: [move('m1', T1, 3, 1)] }, { narration: [] }],
    });
    const acted = ok(await playGmTurn(acts.deps, context({ earlier: [GALLERY] }), scene));
    expect(acted.blocks).toStrictEqual([]);
    expect(JSON.stringify(acts.requests[1])).not.toContain('the table has read that already');
    const silent = setup({ steps: [{ narration: [] }] });
    expect(ok(await playGmTurn(silent.deps, context(), scene)).steps).toBe(1);
  });

  test('propose keeps the narration shaped the same way', async () => {
    const { deps, proposals } = setup({
      steps: [{ narration: [...say(GALLERY), ...say('¿Qué hacéis?')] }],
    });
    await proposeGmTurn(deps, context({ earlier: [GALLERY] }), scene);
    expect(proposals.kept[0]?.blocks).toStrictEqual([{ kind: 'narration', text: '¿Qué hacéis?' }]);
  });

  test('propose keeps the input, the person and the calls of the turn, and runs nothing', async () => {
    const { deps, proposals, boards, requests } = setup({
      steps: [{ narration: say('Hola.'), toolCalls: [move('m1', T1, 3, 1)] }],
    });
    const reply = await proposeGmTurn(deps, context(), scene);
    expect(reply).toMatchObject({ ok: true, proposed: true, steps: 1, stop: 'done' });
    expect(requests).toHaveLength(1);
    expect(proposals.kept).toHaveLength(1);
    expect(proposals.kept[0]).toMatchObject({
      campaignId: CAMPAIGN,
      boardId: BOARD,
      requestedBy: 'someone-else',
      input: 'The party enters.',
    });
    expect(proposals.kept[0]?.calls.map((call) => call.id)).toStrictEqual(['m1']);
    expect(boards.moves).toHaveLength(0);
  });

  test('propose keeps a null input as null', async () => {
    const { deps, proposals } = setup({ steps: [{ narration: say('Hola.') }] });
    await proposeGmTurn(deps, context({ input: null }), scene);
    expect(proposals.kept[0]?.input).toBeNull();
  });

  test('propose never goes past two steps, whatever the limits of the context', async () => {
    const { deps, requests } = setup({
      steps: [
        { narration: [{ kind: 'speech', speakerId: 'nobody', text: 'Hi' }] },
        { narration: [{ kind: 'speech', speakerId: 'nobody', text: 'Hi' }] },
        { narration: say('Never.') },
      ],
    });
    const reply = await proposeGmTurn(
      deps,
      context({ limits: { ...deps.limits, maxSteps: 4 } }),
      scene,
    );
    expect(reply).toStrictEqual({ ok: false, error: 'invalid_reply' });
    expect(requests).toHaveLength(2);
    expect(requests[1]?.mustTell).toBeUndefined();
  });

  test('propose uses the other limits of the context', async () => {
    const { deps } = setup({ steps: [{ narration: say('Hola.') }] });
    const reply = await proposeGmTurn(
      deps,
      context({ limits: { ...deps.limits, estimateMicrousd: 10_000_000 } }),
      scene,
    );
    expect(reply).toMatchObject({ ok: false, error: 'out_of_budget' });
  });
});
