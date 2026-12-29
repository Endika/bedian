import { describe, expect, test, vi } from 'vitest';
import { GM_COMBAT_TOOLS, GM_TOOLS } from '../../../src/application/ai/gmTools';
import type { BoardToken } from '../../../src/domain/board/BoardToken';
import type { GiveAward } from '../../../src/server/ai/award';
import type { RawToolCall } from '../../../src/server/ai/gmPorts';
import { DEFAULT_TURN_LIMITS, playGmTurn } from '../../../src/server/ai/gmTurnHandler';
import { fail, succeed } from '../../../src/server/ai/toolResult';
import type { EffectReply } from '../../../src/server/combat/effectHandler';
import { noGift } from '../../fakes/noGift';
import { boardToken, HIDDEN_FOE, T1, T2 } from '../board/boardFixtures';
import { BOARD, CAMPAIGN, ok, type Step, say, setup } from './gmTurnHarness';

describe('the turns of a combat', () => {
  const scene = { blocks: [], speakerIds: ['npc-1'] };
  const context = (extra: object = {}) => ({
    userId: 'gm',
    campaignId: CAMPAIGN,
    boardId: BOARD,
    input: null,
    limits: { ...DEFAULT_TURN_LIMITS, estimateMicrousd: 100 },
    ...extra,
  });
  const attack = (id: string): RawToolCall => ({
    id,
    name: 'attack',
    arguments: { tokenId: T1, targetId: T2, entry: 'Garras' },
  });
  const names = (tools: readonly unknown[]) => tools.map((tool) => (tool as { name: string }).name);

  test('offer the tools of a combat, and the others when there is none', async () => {
    const outside = setup({ steps: [{}] });
    await playGmTurn(outside.deps, context(), scene);
    expect(names(outside.requests[0]?.tools ?? [])).toStrictEqual(names(GM_TOOLS));
    const inside = setup({ steps: [{}] });
    await playGmTurn(
      inside.deps,
      context({ combat: { combatId: 'k1', round: 1, position: 1, plays: false } }),
      scene,
    );
    expect(names(inside.requests[0]?.tools ?? [])).toStrictEqual(
      names(GM_COMBAT_TOOLS).filter((name) => name !== 'end_turn'),
    );
  });

  describe('with an effect made up for a character', () => {
    const hero = boardToken({ id: T1, characterId: 'c1' });
    const foe = boardToken({ id: T2, side: 'foe' });
    const bolt = (id: string, tokenId = T1): RawToolCall => ({
      id,
      name: 'attack',
      arguments: {
        tokenId,
        targetId: T2,
        bonus: 7,
        damage: '2d10',
        damageType: 'fire',
        range: 'ranged',
      },
    });
    const cast: RawToolCall = {
      id: 's1',
      name: 'cast_spell',
      arguments: { characterId: 'c1', spellId: 'ice-knife' },
    };
    const played = async (toolCalls: RawToolCall[], award: GiveAward = noGift) => {
      const { deps, combat, requests } = setup({ steps: [{ toolCalls }, {}] });
      combat.answers.tokens = [foe, hero];
      await playGmTurn({ ...deps, award }, context(), scene);
      return {
        acts: combat.calls.filter(({ method }) => method === 'act').length,
        read: JSON.stringify(requests[1]),
      };
    };

    test('doubt once whether it is a spell of its sheet', async () => {
      const once = await played([bolt('b1')]);
      expect(once.acts).toBe(0);
      expect(once.read).toContain(
        'error maybe_a_spell {} (if this is a spell that its sheet lists',
      );
      expect((await played([bolt('b1'), bolt('b2')])).acts).toBe(1);
      expect((await played([attack('a1'), bolt('b1')])).acts).toBe(1);
    });

    test('do not doubt a creature with no sheet, an attack of the list nor what follows a casting', async () => {
      expect((await played([bolt('b1', T2)])).acts).toBe(1);
      expect((await played([attack('a1')])).acts).toBe(1);
      const paid: GiveAward = async (_context, call) => succeed(call, {});
      expect((await played([cast, bolt('b1')], paid)).acts).toBe(1);
      const cantrip: GiveAward = async (_context, call) => fail(call, 'no_slot_needed');
      expect((await played([cast, bolt('b1')], cantrip)).acts).toBe(1);
    });
  });

  describe('that a player gives up', () => {
    const answering = (endTurn: () => void) =>
      context({ combat: { combatId: 'k1', round: 1, position: 1, plays: false }, endTurn });
    const ending = (tokenId: string) => ({
      steps: [{ toolCalls: [{ id: 'e1', name: 'end_turn', arguments: { tokenId } }] }, {}],
    });

    test('offer the way to end it, and ask for it when the character is of the turn', async () => {
      const { deps, combat, requests } = setup(ending(T1));
      combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T1] };
      const endTurn = vi.fn();
      await playGmTurn(deps, answering(endTurn), scene);
      expect(names(requests[0]?.tools ?? [])).toStrictEqual(names(GM_COMBAT_TOOLS));
      expect(endTurn).toHaveBeenCalledOnce();
      expect(JSON.stringify(requests[1])).toContain('ok {\\"ends\\":true}');
    });

    const heal: RawToolCall = {
      id: 'h1',
      name: 'heal',
      arguments: { tokenId: T2, amount: 5 },
    };
    const over: RawToolCall = {
      id: 'e1',
      name: 'end_turn',
      arguments: { tokenId: T1 },
    };
    const told = [{ kind: 'narration', text: 'Ana cierra la herida y baja el arma.' }];

    test.each([
      ['ends at once when it is told and nothing of it can surprise', [heal, over], told, 1],
      ['is asked again when nothing was told', [heal, over], [], 2],
      ['is asked again when an answer has to be read', [attack('a1'), over], told, 2],
      ['is asked again when the turn is not given up', [heal], told, 2],
      [
        'is asked again when a call was refused',
        [{ id: 'd1', name: 'take_action', arguments: { tokenId: T1, action: 'dodge' } }, over],
        told,
        2,
      ],
    ])('%s', async (_what, toolCalls, narration, calls) => {
      const { deps, combat, requests } = setup({
        steps: [{ toolCalls, narration }, { narration: told }],
      });
      combat.answers.effect = { ok: true, result: { healed: 5 } };
      combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T1] };
      const reply = await playGmTurn(deps, answering(vi.fn()), scene);
      expect(requests).toHaveLength(calls);
      expect(reply).toMatchObject({ ok: true, stop: 'done', steps: calls });
    });

    test.each([
      ['Corro hasta Keth.', 0],
      ['Busco la muralla inacabada.', 0],
      ['Doy un repaso a la sala.', 0],
      ['Doy un paso atrás y golpeo.', 0],
      ['Pasamos la puerta.', 0],
      ['Acabo con la sombra.', 0],
      ['Termino con ella.', 0],
      ['Estoy lista para golpear.', 0],
      ['El fin de la sombra ha llegado, golpeo.', 0],
      ['Golpeo y TERMINO mi turno.', 1],
      ['Terminamos.', 1],
      ['Con eso he terminado.', 1],
      ['Doy por terminada la jugada.', 1],
      ['Quiero terminar.', 1],
      ['Acabo mi turno.', 1],
      ['Acabamos aquí.', 1],
      ['He acabado.', 1],
      ['Jugada acabada.', 1],
      ['Voy a acabar.', 1],
      ['Finalizo.', 1],
      ['Finalizamos.', 1],
      ['Quiero finalizar.', 1],
      ['Me escondo, paso.', 1],
      ['Paso', 1],
      ['Paso el turno.', 1],
      ['Pasamos.', 1],
      ['Cedo mi turno.', 1],
      ['¡Listo!', 1],
      ['Lista.', 1],
      ['Fin.', 1],
      ['Nada mas.', 1],
      ['No hago nada más.', 1],
      ['Eso es todo.', 1],
      ['Ya está.', 1],
      ['Ya esta', 1],
      ['I end my turn.', 1],
      ['I pass my turn', 1],
      ['Done', 1],
      ['', 1],
      [undefined, 1],
    ])('is over only when the player has said so: %j', async (wrote, ends) => {
      const { deps, combat, requests } = setup({ steps: [{ toolCalls: [over] }, {}] });
      combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T1] };
      const endTurn = vi.fn();
      await playGmTurn(deps, { ...answering(endTurn), wrote }, scene);
      expect(endTurn).toHaveBeenCalledTimes(ends);
      expect(JSON.stringify(requests[1]).includes('error not_given_up {} (the player')).toBe(
        ends === 0,
      );
    });

    test('wait for what was refused to be put right, once', async () => {
      const dodge = { id: 'd1', name: 'take_action', arguments: { tokenId: T1, action: 'dodge' } };
      const { deps, combat, requests } = setup({
        steps: [{ toolCalls: [dodge, heal, over] }, { toolCalls: [over] }, {}],
      });
      combat.answers.effect = { ok: true, result: { healed: 5 } };
      combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T1] };
      const endTurn = vi.fn();
      await playGmTurn(deps, answering(endTurn), scene);
      expect(JSON.stringify(requests[1])).toContain('act_refused {} (what the character tried');
      expect(endTurn).toHaveBeenCalledOnce();
    });

    const missile: RawToolCall = {
      id: 'c1',
      name: 'cast_spell',
      arguments: { characterId: 'c1', spellId: 'magic-missile' },
    };
    const harm: RawToolCall = {
      id: 'g1',
      name: 'apply_damage',
      arguments: { tokenId: T2, dice: '3d4+3', damageType: 'force' },
    };

    const coins: RawToolCall = {
      id: 'o1',
      name: 'change_coins',
      arguments: { characterId: 'c1', amount: -1, currency: 'gp' },
    };

    const cast: GiveAward = async (_context, call) => succeed(call, { what: 'Proyectil mágico' });
    const whole: GiveAward = async (_context, call) => succeed(call, { cast: '{}' });
    const hurt: EffectReply = { ok: true, result: { hitPoints: 5 } };
    const unhurt: EffectReply = { ok: false, error: 'already_dead' };

    test.each([
      ['wait for a spell that nothing has come of, once', cast, hurt, [missile, over], true],
      ['wait for a spell whose damage was refused', cast, unhurt, [missile, harm, over], true],
      ['do not wait for a spell that was dealt', cast, hurt, [missile, harm, over], false],
      ['do not wait for a spell that the server cast whole', whole, hurt, [missile, over], false],
      ['do not wait for a spell that was not cast', noGift, hurt, [missile, over], false],
      ['do not wait for a turn with no spell in it', cast, hurt, [coins, over], false],
    ])('%s', async (_what, award, effect, toolCalls, waits) => {
      const { deps, combat, requests } = setup({
        steps: [{ toolCalls }, { toolCalls: waits ? [over] : [] }, {}],
      });
      combat.answers.effect = effect;
      combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T1] };
      const endTurn = vi.fn();
      await playGmTurn({ ...deps, award }, answering(endTurn), scene);
      expect(JSON.stringify(requests[1]).includes('spell_undone {} (the slot is spent')).toBe(
        waits,
      );
      expect(endTurn).toHaveBeenCalledOnce();
    });

    test('do not wait once the character has managed to act', async () => {
      const { deps, combat, requests } = setup({
        steps: [{ toolCalls: [attack('a1'), over], narration: told }, {}],
      });
      combat.answers.act = { ok: true, round: 1, position: 1 };
      combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T1] };
      const endTurn = vi.fn();
      await playGmTurn(deps, answering(endTurn), scene);
      expect(JSON.stringify(requests[1])).not.toContain('act_refused');
      expect(endTurn).toHaveBeenCalledOnce();
    });

    test.each([
      ['of nobody', null],
      ['of another', { combatId: 'k1', round: 1, position: 1, tokenIds: [T2] }],
    ])('refuse it when the turn is %s', async (_whose, turn) => {
      const { deps, combat, requests } = setup(ending(T1));
      combat.answers.turn = turn;
      const endTurn = vi.fn();
      await playGmTurn(deps, answering(endTurn), scene);
      expect(endTurn).not.toHaveBeenCalled();
      expect(JSON.stringify(requests[1])).toContain('not_your_turn');
    });
  });

  describe('a walk that a player may not have asked for', () => {
    const walk = (said?: string, tokenId = T1): RawToolCall => ({
      id: 'w1',
      name: 'move_token',
      arguments: { tokenId, x: 2, y: 1, ...(said === undefined ? {} : { said }) },
    });
    const asking = {
      narration: [...say('Desde ahí le darías a Drako. ¿Te mueves?'), ...say('El fuego espera.')],
    };
    const play = async (
      wrote: string | undefined,
      call: RawToolCall,
      { mayEnd = true, characterId = 'ch1' as string | null, answers = [asking, asking] } = {},
      error?: 'friends_there',
    ) => {
      const played = setup({ steps: [{ toolCalls: [call] }, ...answers] });
      played.combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T1] };
      played.combat.answers.tokens = [
        boardToken({ id: T1, characterId }),
        boardToken({ id: 'other', characterId: null }),
      ];
      if (error) played.combat.answers.act = { ok: false, error };
      const reply = await playGmTurn(
        played.deps,
        context({
          combat: { combatId: 'k1', round: 1, position: 1, plays: false },
          wrote,
          ...(mayEnd ? { endTurn: () => undefined } : {}),
        }),
        scene,
      );
      const read = JSON.stringify(played.requests[1]);
      return {
        blocks: ok(reply).blocks,
        steps: played.requests.length,
        stopped: read.includes('error not_said_to_move'),
        read,
        last: JSON.stringify(played.requests.at(-1)),
      };
    };

    test('is not made, and the question to the player is the answer', async () => {
      const { blocks, steps, stopped, read } = await play('Lanzo fuego a Snag.', walk());
      expect(stopped).toBe(true);
      expect(read).toContain(
        'the player has not said that their character moves, and a walk may cost it a blow: it stays where it is.',
      );
      expect(steps).toBe(2);
      expect(blocks).toStrictEqual(asking.narration);
    });

    test('is asked about even if the first answer forgets to', async () => {
      const flat = { narration: say('Desde ahí le darías a Drako.') };
      const { blocks, steps, last } = await play('Lanzo fuego a Snag.', walk(), {
        answers: [flat, asking],
      });
      expect(steps).toBe(3);
      expect(last).toContain('- nothing was done: the player waits for a question');
      expect(blocks).toStrictEqual(asking.narration);
    });

    test('is not, and neither is an area that would catch a friend: both end in a question', async () => {
      const { steps, blocks } = await play(
        'Lanzo fuego a Snag.',
        attack('a1'),
        {},
        'friends_there',
      );
      expect(steps).toBe(2);
      expect(blocks).toStrictEqual(asking.narration);
    });

    test.each([
      ['words that the player did not write', 'me acerco'],
      ['half a word of the player', 'Lanz'],
      ['nothing but signs', '...'],
    ])('is not made with %s', async (_, said) => {
      expect((await play('Lanzo fuego a Snag.', walk(said))).stopped).toBe(true);
    });

    test.each([
      ['as they were written', 'doy un paso atrás'],
      ['with other signs, accents and capitals', '¡Doy  un paso, atras!'],
    ])('is made with the words of the player %s', async (_, said) => {
      expect((await play('Doy un paso atrás y lanzo fuego.', walk(said))).stopped).toBe(false);
    });

    test.each([
      ['a creature', 'Lanzo fuego.', walk(), { characterId: null }],
      ['somebody who is not there', 'Lanzo fuego.', walk(undefined, T2), {}],
      ['a turn in which the player wrote nothing', undefined, walk(), {}],
      ['a turn that is not of a player', 'Lanzo fuego.', walk(), { mayEnd: false }],
      ['another call', 'Lanzo fuego.', attack('a1'), {}],
    ])('does not stop %s', async (_, wrote, call, extra) => {
      expect((await play(wrote, call, extra)).stopped).toBe(false);
    });
  });

  describe('a step aside to cast from there', () => {
    const step = (tokenId = T1): RawToolCall => ({
      id: 'w1',
      name: 'move_token',
      arguments: { tokenId, x: 2, y: 1, said: 'me aparto' },
    });
    const cast: RawToolCall = {
      id: 's1',
      name: 'cast_spell',
      arguments: { characterId: 'ch1', spellId: 'burning-hands' },
    };
    const stopped = async (
      calls: RawToolCall[],
      {
        wrote = 'Vale, me aparto y lo lanzo.',
        mayEnd = true,
        characterId = 'ch1' as string | null,
      } = {},
    ) => {
      const told = { narration: say('¿Qué más?') };
      const played = setup({
        steps: [...calls.map((call) => ({ toolCalls: [call] })), told, told],
      });
      played.combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T1] };
      played.combat.answers.tokens = [
        boardToken({ id: T1, characterId }),
        boardToken({ id: 'other', characterId: null }),
      ];
      await playGmTurn(
        played.deps,
        context({
          combat: { combatId: 'k1', round: 1, position: 1, plays: false },
          wrote,
          ...(mayEnd ? { endTurn: () => undefined } : {}),
        }),
        scene,
      );
      const read = JSON.stringify(played.requests.at(-1));
      return {
        times: read.split('error cast_first').length - 1,
        disengageFirst: read.split('error disengage_first').length - 1,
        read,
      };
    };

    test('waits until the spell has said from where it can be cast', async () => {
      const { times, read } = await stopped([step()]);
      expect(times).toBe(1);
      expect(read).toContain('they step aside to cast from there: send cast_spell first');
    });

    test('is made when it is sent again, or after the spell', async () => {
      expect((await stopped([step(), step()])).times).toBe(1);
      expect((await stopped([cast, step()])).times).toBe(0);
    });

    describe('of a player who disengages', () => {
      const wrote = 'Me destrabo y me aparto.';
      const act: RawToolCall = {
        id: 'd1',
        name: 'take_action',
        arguments: { tokenId: T1, action: 'disengage' },
      };

      test('waits until they have taken the action', async () => {
        const { disengageFirst, read } = await stopped([step()], { wrote });
        expect(disengageFirst).toBe(1);
        expect(read).toContain('send take_action with \\"disengage\\" first');
      });

      test('is made when it is sent again, or after the action', async () => {
        expect((await stopped([step(), step()], { wrote })).disengageFirst).toBe(1);
        expect((await stopped([act, step()], { wrote })).disengageFirst).toBe(0);
      });

      test.each([
        ['a player who does not say so', [step()], { wrote: 'Me aparto.' }],
        ['a turn in which the player wrote nothing', [step()], { wrote: '' }],
        ['a creature', [step()], { wrote, characterId: null }],
        ['a turn that is not of a player', [step()], { wrote, mayEnd: false }],
        ['another call', [attack('a1')], { wrote }],
      ])('does not stop %s', async (_, calls, extra) => {
        expect((await stopped(calls, extra)).disengageFirst).toBe(0);
      });
    });

    test('does not stop a turn in which the player wrote nothing', async () => {
      expect((await stopped([step()], { wrote: '' })).times).toBe(0);
    });

    test.each([
      ['a player who casts nothing', [step()], { wrote: 'Me aparto.' }],
      ['a creature', [step()], { characterId: null }],
      ['a turn that is not of a player', [step()], { mayEnd: false }],
      ['another call', [attack('a1')], {}],
    ])('does not stop %s', async (_, calls, extra) => {
      expect((await stopped(calls, extra)).times).toBe(0);
    });
  });

  describe('a creature told unconscious', () => {
    const sleep = (over: object = {}): RawToolCall => ({
      id: 'u1',
      name: 'set_condition',
      arguments: { tokenId: T1, conditionId: 'unconscious', on: true, ...over },
    });
    const doubts = async (calls: RawToolCall[], hpCurrent: number | null = 13, fighting = true) => {
      const told = { narration: say('¿Qué más?') };
      const { deps, combat, requests } = setup({
        steps: [...calls.map((call) => ({ toolCalls: [call] })), told, told],
      });
      combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T1] };
      combat.answers.tokens = [
        boardToken({ id: 'other', hpCurrent: 9, hpMax: 9 }),
        boardToken({ id: T1, hpCurrent, hpMax: hpCurrent === null ? null : 20 }),
      ];
      const combatTurn = { combatId: 'k1', round: 1, position: 1, plays: false };
      await playGmTurn(deps, context(fighting ? { combat: combatTurn } : {}), scene);
      const read = JSON.stringify(requests.at(-1));
      return { times: read.split('error not_fallen').length - 1, read };
    };

    test('with hit points left is doubted once', async () => {
      const { times, read } = await doubts([sleep()]);
      expect(times).toBe(1);
      expect(read).toContain('this one has hit points left and is up. Tell it hurt at most');
      expect((await doubts([sleep(), sleep()])).times).toBe(1);
      expect((await doubts([sleep()], 1)).times).toBe(1);
    });

    test.each<[string, RawToolCall, (number | null)?, boolean?]>([
      ['one at 0 hit points', sleep(), 0],
      ['one with none to count', sleep(), null],
      ['another condition', sleep({ conditionId: 'prone' })],
      ['one that wakes up', sleep({ on: false })],
      ['one out of a combat', sleep(), 13, false],
      ['another call', attack('a1')],
    ])('is not doubted for %s', async (_, call, hitPoints, fighting) => {
      expect((await doubts([call], hitPoints, fighting)).times).toBe(0);
    });
  });

  describe('whose calls were all refused', () => {
    const fighting = (plays: boolean) =>
      context({
        combat: { combatId: 'k1', round: 1, position: 1, plays },
        limits: { ...DEFAULT_TURN_LIMITS, maxSteps: 2 },
      });
    const swing = (id: string, text: string) => ({ narration: say(text), toolCalls: [attack(id)] });
    const playing = async (plays: boolean, steps: ReturnType<typeof swing>[]) => {
      const { deps, combat } = setup({ steps });
      combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T1] };
      return ok(await playGmTurn(deps, fighting(plays), scene)).blocks;
    };

    test('ask a creature for no last word', async () => {
      const { deps, requests, combat } = setup({
        steps: [swing('a1', 'Uno.'), swing('a2', 'Dos.')],
      });
      combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T1] };
      await playGmTurn(deps, fighting(true), scene);
      expect(requests.map(({ mustTell }) => mustTell)).toStrictEqual([undefined, undefined]);
    });

    test('do not tell a blow of a creature that never came', async () => {
      expect(
        await playing(true, [swing('a1', 'El goblin ataca.'), swing('a2', 'El goblin insiste.')]),
      ).toStrictEqual([]);
    });

    test('keep what was told before of what did happen', async () => {
      const { deps, combat } = setup({
        steps: [
          {
            narration: say('El goblin acierta.'),
            toolCalls: [attack('a1'), { id: 'y', name: 'dance', arguments: {} }],
          },
          {
            narration: say('El goblin te alcanza de nuevo.'),
            toolCalls: [{ id: 'z', name: 'dance', arguments: {} }],
          },
        ],
      });
      combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T1] };
      combat.answers.act = { ok: true, round: 1, position: 1 };
      expect(ok(await playGmTurn(deps, fighting(true), scene)).blocks).toStrictEqual(
        say('El goblin acierta.'),
      );
    });

    test('still answer a player, who waits for one', async () => {
      expect(
        await playing(false, [swing('a1', 'Atacas al goblin.'), swing('a2', 'Vuelves a atacar.')]),
      ).toStrictEqual(say('Vuelves a atacar.'));
    });
  });

  describe('with several blows in one answer', () => {
    const fighting = () =>
      context({ combat: { combatId: 'k1', round: 1, position: 1, plays: false } });
    const landed = (fell?: 'down') => ({
      ok: true as const,
      round: 1,
      position: 1,
      attack: { total: 17, natural: 12, outcome: 'hit' as const, damage: 7, ...(fell && { fell }) },
    });
    const at = (id: string, targetId: string): RawToolCall => ({
      id,
      name: 'attack',
      arguments: { tokenId: T1, targetId, entry: 'Garras' },
    });
    const heal: RawToolCall = { id: 'h1', name: 'heal', arguments: { tokenId: T2, amount: 5 } };

    describe('sent with a spell', () => {
      const cast = (id: string): RawToolCall => ({
        id,
        name: 'cast_spell',
        arguments: { characterId: 'c1', spellId: 'cure-wounds' },
      });
      const effects = async (toolCalls: RawToolCall[], codes: (string | undefined)[]) => {
        const { deps, combat } = setup({ steps: [{ toolCalls }, {}] });
        const award: GiveAward = async (_context, call) => {
          const code = codes.shift();
          return code === undefined ? succeed(call, {}) : fail(call, code);
        };
        await playGmTurn({ ...deps, award }, fighting(), scene);
        return combat.calls.map(({ method }) => method);
      };

      test('do nothing when it was refused, but a blow with a weapon still lands', async () => {
        const { deps, combat, requests } = setup({
          steps: [{ toolCalls: [cast('s1'), heal, at('a1', T2)] }, {}],
        });
        combat.answers.act = landed();
        const award: GiveAward = async (_context, call) => fail(call, 'spell_not_ready');
        await playGmTurn({ ...deps, award }, fighting(), scene);
        expect(combat.calls.map(({ method }) => method)).toStrictEqual(['act']);
        expect(requests[1]?.context.at(-1)?.content).toContain(
          'h1 unknown tool: error spell_refused {} (the spell sent before it in this answer was refused, so it does nothing: send it again only if it comes from something else)',
        );
      });

      test('go on when it was cast, when a cantrip needed no call and when a later one is cast', async () => {
        expect(await effects([cast('s1'), heal], [undefined])).toStrictEqual(['effect']);
        expect(await effects([cast('s1'), heal], ['no_slot_needed'])).toStrictEqual(['effect']);
        expect(
          await effects([cast('s1'), cast('s2'), heal], ['no_slots_left', undefined]),
        ).toStrictEqual(['effect']);
      });
    });

    test('do not strike again whoever fell to the one before, and choose again', async () => {
      const { deps, combat, requests } = setup({
        steps: [{ toolCalls: [at('a1', T2), at('a2', T2), at('a3', T1), heal] }, {}],
      });
      combat.answers.act = landed('down');
      const reply = await playGmTurn(deps, fighting(), scene);
      expect(combat.calls.map(({ method }) => method)).toStrictEqual(['act', 'act', 'effect']);
      expect(reply).toMatchObject({
        tools: [
          { id: 'a1', ok: true },
          { id: 'a2', ok: false, code: 'target_fell' },
          { id: 'a3', ok: true },
          { id: 'h1' },
        ],
      });
      expect(JSON.stringify(requests[1])).toContain(
        'your target fell to the blow before this one: choose again, as the mode of the table says',
      );
    });

    test('go on with what is no blow after a fall that no blow made', async () => {
      const hurt = { id: 'd1', name: 'apply_damage', arguments: { tokenId: T2, dice: '1d6' } };
      const { deps, combat } = setup({ steps: [{ toolCalls: [hurt, heal] }, {}] });
      combat.answers.effect = { ok: true, result: { fell: 'down' } } as never;
      await playGmTurn(deps, fighting(), scene);
      expect(combat.calls.map(({ method }) => method)).toStrictEqual(['effect', 'effect']);
    });

    test('strike again whoever still stands', async () => {
      const { deps, combat } = setup({ steps: [{ toolCalls: [attack('a1'), attack('a2')] }, {}] });
      combat.answers.act = landed();
      await playGmTurn(deps, fighting(), scene);
      expect(combat.calls).toHaveLength(2);
    });
  });

  describe('a character who lies at 0 hit points', () => {
    const foe = boardToken({ side: 'foe' });
    const fallen = boardToken({ id: T2, characterId: 'ch2', hpCurrent: 0, hpMax: 9 });
    const strike = async (tokens: BoardToken[], sparesFallen = true) => {
      const spared = { ...scene, sparesFallen };
      const played = setup({ steps: [{ toolCalls: [attack('a1')] }, {}] });
      played.combat.answers.tokens = tokens;
      await playGmTurn(
        played.deps,
        context({ combat: { combatId: 'k1', round: 1, position: 1, plays: false } }),
        spared,
      );
      return { blows: played.combat.calls.length, read: JSON.stringify(played.requests[1]) };
    };

    test('is struck by no foe where the table spares them, and the model is told whom to turn to', async () => {
      const { blows, read } = await strike([foe, fallen]);
      expect(blows).toBe(0);
      expect(read).toContain('error target_fell');
      expect(read).toContain(
        'at this table no foe strikes a character who lies at 0 hit points: it turns to someone still standing, or robs, captures or leaves the fallen',
      );
    });

    test('is struck where the table does not spare them', async () => {
      expect((await strike([foe, fallen], false)).blows).toBe(1);
    });

    test.each([
      ['a character on their feet', [foe, { ...fallen, hpCurrent: 1 }]],
      ['a creature that is down', [foe, { ...fallen, characterId: null }]],
      ['a blow that no foe strikes', [boardToken(), fallen]],
      ['a target that is not on the board', [foe]],
      ['an attacker that is not on the board', [fallen]],
    ])('is not %s', async (_, tokens) => {
      expect((await strike(tokens)).blows).toBe(1);
    });

    test('may still be healed', async () => {
      const heal = { id: 'h1', name: 'heal', arguments: { tokenId: T2, amount: 5 } };
      const played = setup({ steps: [{ toolCalls: [heal] }, {}] });
      const reads = vi.spyOn(played.combat, 'tokens');
      await playGmTurn(played.deps, context(), { ...scene, sparesFallen: true });
      expect(played.combat.calls).toHaveLength(1);
      expect(reads).not.toHaveBeenCalled();
    });
  });

  describe('the answer to a player in their turn', () => {
    const told = { narration: say('La esfera arrolla al goblin.') };
    const answer = async (wrote: string | undefined, steps: readonly Step[], mayEnd = true) => {
      const played = setup({ steps });
      played.combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T1] };
      played.combat.answers.act = { ok: true, round: 1, position: 1 };
      const reply = await playGmTurn(
        { ...played.deps, award: async (_context, call) => succeed(call, {}) },
        context({
          combat: { combatId: 'k1', round: 1, position: 1, plays: false },
          wrote,
          ...(mayEnd ? { endTurn: () => undefined } : {}),
        }),
        scene,
      );
      return { reply: ok(reply), requests: played.requests };
    };

    test('it is asked for once more when it tells a deed and calls nothing', async () => {
      const done = { narration: say('El capitán cae.'), toolCalls: [attack('a1')] };
      const { reply, requests } = await answer('Le ataco.', [
        told,
        done,
        { narration: done.narration },
      ]);
      expect(JSON.stringify(requests[1])).toContain(
        '- nothing was done: no call was sent, so nothing that the answer tells has happened',
      );
      expect(reply.blocks).toStrictEqual(done.narration);
    });

    test('a walk that they wrote is asked for by name', async () => {
      const { requests } = await answer('Corro hasta la entrada.', [told, told]);
      const read = JSON.stringify(requests[1]);
      expect(read).toContain(
        '- nothing was done: the player has written that their character moves, and it has not moved: send move_token now',
      );
      expect(read).not.toContain('no call was sent');
    });

    test('it is asked for only once', async () => {
      expect((await answer('Le ataco.', [told, told, told])).requests).toHaveLength(2);
    });

    describe('that leaves out the walk they wrote', () => {
      const blow = { ...told, toolCalls: [attack('a1')] };
      const walk = (said: string) => ({
        ...told,
        toolCalls: [{ id: 'm1', name: 'move_token', arguments: { tokenId: T1, x: 1, y: 1, said } }],
      });
      const both = 'Le ataco, luego corro hasta la puerta y le ataco otra vez.';

      test('is asked for it once, and the blow stands', async () => {
        const { requests } = await answer(both, [blow, told, told, told]);
        expect(requests).toHaveLength(3);
        const read = JSON.stringify(requests[2]);
        expect(read).toContain('- not all was done: the calls that went well stand');
        expect(read).not.toContain('nothing was done');
      });

      test.each([
        ['when it has sent the walk', both, [blow, walk('corro hasta la puerta'), told, told], 3],
        ['when it asked whether they walk', both, [blow, walk('salta al vacío'), told, told], 3],
        ['when they wrote of none', 'Le ataco.', [blow, told, told], 2],
        ['when they ask something', '¿Le ataco y corro?', [blow, told, told], 2],
      ])('is not asked for it %s', async (_, wrote, steps, asked) => {
        expect((await answer(wrote, steps)).requests).toHaveLength(asked);
      });

      describe('and wrote of another before the blow', () => {
        const three = 'Me acerco a Snag, le ataco y luego corro hasta la puerta.';
        const comes = walk('Me acerco a Snag');
        const cast = {
          ...told,
          toolCalls: [
            { id: 'c1', name: 'cast_spell', arguments: { characterId: 'c1', spellId: 'bless' } },
          ],
        };
        const looks = {
          ...told,
          toolCalls: [{ id: 's1', name: 'search', arguments: { tokenId: T1 } }],
        };

        test.each([
          ['is asked for the second one', three, [comes, blow, told, told], true],
          ['is asked for it after a spell too', three, [comes, cast, told, told], true],
          ['is not once both are made', three, [comes, blow, comes, told, told], false],
          ['is not when nothing was done since the walk', three, [comes, looks, told, told], false],
          [
            'is not when they wrote of one',
            'Me acerco y le ataco.',
            [comes, blow, told, told],
            false,
          ],
        ])('%s', async (_, wrote, steps, asked) => {
          const { requests } = await answer(wrote, steps);
          expect(JSON.stringify(requests).includes('not all was done')).toBe(asked);
        });
      });

      test('is not asked for it in the turn of somebody else', async () => {
        expect((await answer(both, [blow, told, told], false)).requests).toHaveLength(2);
      });
    });

    test.each([
      ['who asks something', '¿Le veo desde aquí?', true],
      ['who wrote nothing', undefined, true],
      ['whose turn it is not', 'Le ataco.', false],
    ])('it is not asked for with one %s', async (_, wrote, mayEnd) => {
      expect((await answer(wrote, [told, told], mayEnd)).requests).toHaveLength(1);
    });
  });

  describe('the turn of a creature that does nothing', () => {
    const idle = { narration: say('El capitán agoniza y no actúa.') };
    const captain = boardToken({ side: 'foe', label: 'Capitán', hpCurrent: 27, hpMax: 58 });
    const passing = async (
      steps: readonly Step[],
      plays = true,
      token = captain,
      earlier: readonly string[] = [],
    ) => {
      const other = boardToken({ ...captain, id: T2, label: 'Goblin' });
      const played = setup({ steps });
      played.combat.answers.tokens = [token, other];
      played.combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T1] };
      const reply = await playGmTurn(
        played.deps,
        context({ combat: { combatId: 'k1', round: 1, position: 1, plays }, earlier }),
        scene,
      );
      return { reply: ok(reply), requests: played.requests, calls: played.combat.calls };
    };

    test('is asked for once more, and what it does then is what is told', async () => {
      const { reply, requests, calls } = await passing([
        idle,
        { narration: say('El capitán ruge y golpea.'), toolCalls: [attack('a1')] },
        { narration: say('El capitán ruge y golpea.') },
      ]);
      expect(JSON.stringify(requests[1])).toContain(
        '- nothing was done: Capitán has 27 hit points left, on their feet and able to fight. If the recent turns told a fall, they were wrong: tell how they get up or show they were never beaten, and call attack, force_save or move_token now',
      );
      expect(calls.filter(({ method }) => method === 'act')).toHaveLength(1);
      expect(reply.blocks).toStrictEqual(say('El capitán ruge y golpea.'));
    });

    test('is told that it is on its feet even when what it said was told already', async () => {
      const told = ['El capitán agoniza y no actúa.'];
      const { requests } = await passing([idle, idle], true, captain, told);
      expect(JSON.stringify(requests[1])).toContain('Capitán has 27 hit points left');
    });

    test('is let be when the combat is over', async () => {
      const played = setup({ steps: [idle, idle] });
      played.combat.answers.tokens = [captain];
      const combat = { combatId: 'k1', round: 1, position: 1, plays: true };
      expect(await playGmTurn(played.deps, context({ combat }), scene)).toMatchObject({ ok: true });
      expect(played.requests).toHaveLength(1);
    });

    test('names every creature that shares the turn', async () => {
      const goblin = boardToken({ ...captain, id: T2, label: 'Goblin', hpCurrent: 3 });
      const played = setup({ steps: [idle, idle] });
      played.combat.answers.tokens = [captain, goblin];
      played.combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T1, T2] };
      const combat = { combatId: 'k1', round: 1, position: 1, plays: true };
      await playGmTurn(played.deps, context({ combat }), scene);
      expect(JSON.stringify(played.requests[1])).toContain(
        'Capitán has 27 hit points left, Goblin has 3 hit points left, on their feet',
      );
    });

    test('ends when it does nothing again, and is not asked for of a player', async () => {
      expect((await passing([idle, idle, idle])).requests).toHaveLength(2);
      expect((await passing([idle, idle], false)).requests).toHaveLength(1);
    });

    test.each([
      ['is down', { hpCurrent: 0 }],
      ['has surrendered', { conditions: ['surrendered'] }],
      ['cannot act', { conditions: ['incapacitated'] }],
      ['counts no hit points', { hpCurrent: null }],
    ])('is not asked for of who %s', async (_, more) => {
      expect((await passing([idle, idle], true, { ...captain, ...more })).requests).toHaveLength(1);
    });

    test('is not asked for of who has acted already', async () => {
      const acted = { narration: say('Golpea.'), toolCalls: [attack('a1')] };
      expect((await passing([acted, idle, idle])).requests).toHaveLength(2);
    });
  });

  describe('the end of a combat', () => {
    const end = (id: string): RawToolCall => ({ id, name: 'end_combat', arguments: {} });
    const foe = boardToken({ side: 'foe', visibleToParty: true, label: 'Capitán' });
    const second = boardToken({ ...foe, id: T2, label: 'Goblin' });
    const ending = async (tokens: BoardToken[], ...calls: RawToolCall[]) => {
      const played = setup({ steps: [{ toolCalls: calls }, {}] });
      played.combat.answers.tokens = tokens;
      played.combat.answers.end = { ok: true, ended: true };
      await playGmTurn(
        played.deps,
        context({ combat: { combatId: 'k1', round: 1, position: 1, plays: false } }),
        scene,
      );
      return { ends: played.combat.calls.length, read: JSON.stringify(played.requests[1]) };
    };

    test('is stopped once with foes on their feet, naming them, and goes on when asked again', async () => {
      const { ends, read } = await ending([foe, second, boardToken({ id: HIDDEN_FOE })], end('e1'));
      expect(ends).toBe(0);
      expect(read).toContain('error foes_standing');
      expect(read).toContain(
        'Capitán, Goblin still on their feet, not fallen nor surrendered, whatever was told: go on with the fight. Only if it is over by words, or because one side leaves, call it again',
      );
      expect((await ending([foe], end('e1'), end('e2'))).ends).toBe(1);
    });

    test('is not stopped when no foe is left standing', async () => {
      const surrendered = { ...foe, conditions: ['surrendered'] };
      expect((await ending([surrendered], end('e1'))).ends).toBe(1);
      expect((await ending([], end('e1'))).ends).toBe(1);
    });
  });

  describe('healing with dice', () => {
    const heal = (id: string, more: object = { dice: '2d8' }) => ({
      id,
      name: 'heal',
      arguments: { tokenId: T2, ...more },
    });
    const casting: RawToolCall = {
      id: 'c1',
      name: 'cast_spell',
      arguments: { characterId: 'c1', spellId: 'cure-wounds' },
    };
    const healed = async (toolCalls: RawToolCall[], spell = true) => {
      const award: GiveAward = async (_context, call) =>
        spell ? succeed(call, { what: 'Curar heridas' }) : fail(call, 'no_slot');
      const { deps, combat, requests } = setup({ steps: [{ toolCalls }, {}] });
      combat.answers.effect = { ok: true, result: { healed: 5 } };
      await playGmTurn({ ...deps, award }, context(), scene);
      return {
        times: combat.calls.filter(({ method }) => method === 'effect').length,
        read: JSON.stringify(requests[1]),
      };
    };

    test('is stopped once when no spell was cast, for its slot may be left unspent', async () => {
      const once = await healed([heal('h1')]);
      expect(once.times).toBe(0);
      expect(once.read).toContain('error maybe_uncast {} (no spell has been cast');
      expect((await healed([heal('h1'), heal('h2')])).times).toBe(1);
      expect((await healed([casting, heal('h1')], false)).times).toBe(0);
    });

    test('goes on after a spell, or when what it gives back is fixed', async () => {
      expect((await healed([casting, heal('h1')])).times).toBe(1);
      expect((await healed([heal('h1', { amount: 5 })])).times).toBe(1);
    });
  });

  describe('damage that nobody rolled', () => {
    const hurt = (tokenId: string, more = {}) => ({
      id: `d${tokenId}`,
      name: 'apply_damage',
      arguments: { tokenId, amount: 13, ...more },
    });
    const inCombat = () =>
      context({ combat: { combatId: 'k1', round: 1, position: 1, plays: false } });
    const applied = async (steps: Parameters<typeof setup>[0], table = inCombat()) => {
      const played = setup(steps);
      await playGmTurn(played.deps, table, scene);
      return {
        amounts: played.combat.calls.map(({ args }) => (args[2] as { kind: string }).kind),
        read: JSON.stringify(played.requests[1]),
      };
    };

    test('is stopped once for each token, for it may be a blow already taken', async () => {
      const once = await applied({ steps: [{ toolCalls: [hurt(T1), hurt(T2)] }, {}] });
      expect(once.amounts).toStrictEqual([]);
      expect(once.read).toContain('error maybe_taken');
      expect(once.read).toContain(
        'nobody rolled this damage in this turn. If a blow or a saving throw already told dealt it, it is off the hit points: do not apply it.',
      );
      const again = await applied({
        steps: [{ toolCalls: [hurt(T1)] }, { toolCalls: [hurt(T1)] }, {}],
      });
      expect(again.amounts).toStrictEqual(['damage']);
    });

    test('is taken at once out of a combat', async () => {
      const { amounts } = await applied({ steps: [{ toolCalls: [hurt(T1)] }, {}] }, context());
      expect(amounts).toStrictEqual(['damage']);
    });

    test('is not what follows a roll of this turn, but is what follows one that failed', async () => {
      const roll = {
        id: 'r1',
        name: 'creature_roll',
        arguments: { tokenId: T2, dice: '2d6', reason: 'Fuego' },
      };
      const played = setup({ steps: [{ toolCalls: [roll, hurt(T1)] }, {}] });
      played.combat.answers.effect = { ok: true, result: {} };
      await playGmTurn(played.deps, inCombat(), scene);
      expect(played.combat.calls).toHaveLength(2);
      const failed = setup({ steps: [{ toolCalls: [roll, hurt(T1)] }, {}] });
      failed.combat.answers.effect = { ok: false, error: 'invalid_target' };
      await playGmTurn(failed.deps, inCombat(), scene);
      expect(failed.combat.calls).toHaveLength(1);
    });
  });

  test('give the calls keys of their own when the turn has no key to derive them from', async () => {
    const { deps, combat } = setup({ steps: [{ toolCalls: [attack('a1')] }, {}] });
    await playGmTurn(
      deps,
      context({ combat: { combatId: 'k1', round: 1, position: 1, plays: false } }),
      scene,
    );
    expect(combat.calls.map(({ args }) => args[1])).toStrictEqual([
      'e0000000-0000-4000-8000-000000000001',
    ]);
  });

  test('leave the blow that starts a combat for the turn of who strikes it', async () => {
    const roll = { characterId: T1, dice: '1d20+4', reason: 'Ataque' };
    const rolls = { id: 'r1', name: 'request_roll', arguments: roll };
    const start = { id: 's1', name: 'start_combat', arguments: { tokenIds: [T1, T2] } };
    const hurt = { id: 'd1', name: 'apply_damage', arguments: { tokenId: T2, amount: 5 } };
    const heal = { id: 'h1', name: 'heal', arguments: { tokenId: T2, amount: 5 } };
    const begun = setup({
      steps: [{ toolCalls: [rolls, start] }, { toolCalls: [rolls, hurt, heal] }, {}],
    });
    begun.combat.answers.start = { ok: true, combatId: 'k1' };
    const reply = await playGmTurn(begun.deps, context(), scene);
    expect(
      ok(reply).tools.map((tool) => [tool.id, 'code' in tool ? tool.code : undefined]),
    ).toStrictEqual([
      ['r1', undefined],
      ['s1', undefined],
      ['r1', 'combat_began'],
      ['d1', 'combat_began'],
      ['h1', 'unavailable'],
    ]);
    expect(JSON.stringify(begun.requests[2])).toContain(
      'the combat has just begun and initiative says who acts first: the blow that started it is made in the turn of who strikes it. Roll nothing now: tell how the fight breaks out, and no result of any blow',
    );
    const refused = setup({ steps: [{ toolCalls: [start, hurt] }, {}] });
    await playGmTurn(refused.deps, context(), scene);
    expect(refused.combat.calls.map(({ method }) => method)).toStrictEqual(['start', 'effect']);
  });

  test('let no character roll in the turn of a creature', async () => {
    const roll = { characterId: T1, dice: '1d20+4', reason: 'Ataque' };
    const steps = [{ toolCalls: [{ id: 'r1', name: 'request_roll', arguments: roll }] }, {}];
    const { deps, requests } = setup({ steps });
    const reply = await playGmTurn(
      deps,
      context({ combat: { combatId: 'k1', round: 1, position: 1, plays: true } }),
      scene,
    );
    expect(reply).toMatchObject({ tools: [{ id: 'r1', ok: false, code: 'not_your_turn' }] });
    expect(JSON.stringify(requests[1])).toContain(
      'no character rolls in the turn of a creature: it strikes with attack and asks for saving throws with force_save',
    );
  });

  test('let a turn that plays a creature act only with the creatures of its slot', async () => {
    const { deps, combat } = setup({ steps: [{ toolCalls: [attack('a1')] }, {}] });
    combat.answers.turn = { combatId: 'k1', round: 1, position: 1, tokenIds: [T2] };
    const reply = await playGmTurn(
      deps,
      context({
        stepKey: 'step-9',
        combat: { combatId: 'k1', round: 1, position: 1, plays: true },
      }),
      scene,
    );
    expect(reply).toMatchObject({ tools: [{ id: 'a1', ok: false, code: 'not_your_turn' }] });
    expect(combat.calls.map(({ method }) => method)).toStrictEqual(['turn']);
  });
});
