import { describe, expect, test } from 'vitest';
import { restrictToCompanion } from '../../../src/server/ai/companionToolRunner';
import type { ToolCall } from '../../../src/server/ai/gmPorts';
import { succeed, type ToolContext, type ToolResult } from '../../../src/server/ai/toolResult';

const SELF = { tokenId: 'token-own', characterId: 'char-own' };
const context: ToolContext = { userId: 'gm', campaignId: 'c', boardId: 'b' };

function setup() {
  const ran: ToolCall[] = [];
  const run = restrictToCompanion(async (_context, call): Promise<ToolResult> => {
    ran.push(call);
    return { id: call.id, name: call.name, ok: true, data: { ran: true } };
  }, SELF);
  return { run, ran };
}

const move = (tokenId: string): ToolCall => ({
  id: 'm',
  name: 'move_token',
  args: { tokenId, x: 1, y: 1 },
});
const roll = (characterId: string): ToolCall => ({
  id: 'r',
  name: 'request_roll',
  args: { characterId, dice: '1d20', reason: 'Check' },
});

const search = (tokenId: string): ToolCall => ({ id: 's', name: 'search', args: { tokenId } });

describe('what a companion may call', () => {
  test('looking around with its own token goes through to the runner', async () => {
    const { run, ran } = setup();
    expect(await run(context, search('token-own'))).toMatchObject({ ok: true });
    expect(ran).toStrictEqual([search('token-own')]);
  });

  test('looking around with the token of another is refused and not run', async () => {
    const { run, ran } = setup();
    expect(await run(context, search('token-other'))).toStrictEqual({
      id: 's',
      name: 'search',
      ok: false,
      code: 'not_own_token',
      data: {},
      detail: 'you may only look with your own token',
    });
    expect(ran).toStrictEqual([]);
  });

  test('moving its own token goes through to the runner', async () => {
    const { run, ran } = setup();
    expect(await run(context, move('token-own'))).toStrictEqual({
      id: 'm',
      name: 'move_token',
      ok: true,
      data: { ran: true },
    });
    expect(ran).toStrictEqual([move('token-own')]);
  });

  test('moving its own token beside another one goes through to the runner', async () => {
    const { run, ran } = setup();
    const beside: ToolCall = {
      id: 'm',
      name: 'move_token',
      args: { tokenId: 'token-own', near: 'token-other' },
    };
    expect(await run(context, beside)).toMatchObject({ ok: true });
    expect(ran).toStrictEqual([beside]);
  });

  test('repositioning its own token is refused and not run', async () => {
    const { run, ran } = setup();
    expect(
      await run(context, {
        id: 'm',
        name: 'move_token',
        args: { tokenId: 'token-own', x: 1, y: 1, free: true },
      }),
    ).toStrictEqual({
      id: 'm',
      name: 'move_token',
      ok: false,
      code: 'not_a_walk',
      data: {},
      detail: 'you may only walk, not reposition a token',
    });
    expect(ran).toStrictEqual([]);
  });

  test('may not say that a locked door is open', async () => {
    const { run, ran } = setup();
    expect(
      await run(context, {
        id: 'm',
        name: 'move_token',
        args: { tokenId: 'token-own', x: 1, y: 1, unlock: true },
      }),
    ).toMatchObject({
      ok: false,
      code: 'door_locked',
      detail: 'only the game master says when a locked door is open',
    });
    expect(ran).toStrictEqual([]);
  });

  test('moving another token beside its own is refused and not run', async () => {
    const { run, ran } = setup();
    const result = await run(context, {
      id: 'm',
      name: 'move_token',
      args: { tokenId: 'token-other', near: 'token-own' },
    });
    expect(result).toMatchObject({ ok: false, code: 'not_own_token' });
    expect(ran).toStrictEqual([]);
  });

  test('moving another token is refused and not run', async () => {
    const { run, ran } = setup();
    expect(await run(context, move('token-other'))).toStrictEqual({
      id: 'm',
      name: 'move_token',
      ok: false,
      code: 'not_own_token',
      data: {},
      detail: 'you may only move your own token',
    });
    expect(ran).toStrictEqual([]);
  });

  test('rolling for its own character goes through to the runner', async () => {
    const { run, ran } = setup();
    expect(await run(context, roll('char-own'))).toMatchObject({ ok: true });
    expect(ran).toStrictEqual([roll('char-own')]);
  });

  test('rolling for another character is refused and not run', async () => {
    const { run, ran } = setup();
    expect(await run(context, roll('char-other'))).toStrictEqual({
      id: 'r',
      name: 'request_roll',
      ok: false,
      code: 'not_own_character',
      data: {},
      detail: 'you may only roll for your own character',
    });
    expect(ran).toStrictEqual([]);
  });

  test('its own token is no excuse to roll, nor its own character to move', async () => {
    const { run, ran } = setup();
    expect(await run(context, roll('token-own'))).toMatchObject({ code: 'not_own_character' });
    expect(await run(context, move('char-own'))).toMatchObject({ code: 'not_own_token' });
    expect(ran).toStrictEqual([]);
  });

  test('any other tool is refused and not run, even if the turn was given a wider catalogue', async () => {
    const { run, ran } = setup();
    const harm: ToolCall = { id: 'h', name: 'apply_damage', args: { tokenId: 'token-own' } };
    expect(await run(context, harm)).toStrictEqual({
      id: 'h',
      name: 'apply_damage',
      ok: false,
      code: 'not_a_companion_tool',
      data: {},
      detail: 'you may only move your token, look around, roll for yourself and cast your spells',
    });
    expect(ran).toStrictEqual([]);
  });
});

describe('a companion in a combat', () => {
  const inCombat = (self: Parameters<typeof restrictToCompanion>[1] = SELF, refusing = '') => {
    const ran: ToolCall[] = [];
    const run = restrictToCompanion(
      async (_context, call): Promise<ToolResult> => {
        ran.push(call);
        const { id, name } = call;
        return name === refusing
          ? { id, name, ok: false, code: 'refused', data: {} }
          : { id, name, ok: true, data: {} };
      },
      self,
      true,
    );
    return { run, ran };
  };
  const attack = (
    tokenId: string,
    extra: ToolCall['args'] = { weaponId: 'longsword' },
  ): ToolCall => ({
    id: 'a',
    name: 'attack',
    args: { tokenId, targetId: 'foe', ...extra },
  });
  const action = (tokenId: string): ToolCall => ({
    id: 't',
    name: 'take_action',
    args: { tokenId, action: 'dodge' },
  });

  test('looks around only with its own token, as it does out of a combat', async () => {
    const { run, ran } = inCombat();
    expect(await run(context, search('token-own'))).toMatchObject({ ok: true });
    expect(await run(context, search('token-other'))).toMatchObject({
      ok: false,
      code: 'not_own_token',
    });
    expect(ran).toStrictEqual([search('token-own')]);
  });

  test('attacks with a weapon and acts with its own token', async () => {
    const { run, ran } = inCombat();
    expect(await run(context, attack('token-own'))).toMatchObject({ ok: true });
    expect(await run(context, action('token-own'))).toMatchObject({ ok: true });
    expect(ran).toHaveLength(2);
  });

  test('is refused to act with another token, or to attack with anything but a weapon of its sheet', async () => {
    const { run, ran } = inCombat();
    expect(await run(context, attack('token-other'))).toMatchObject({
      code: 'not_own_token',
      detail: 'you may only act with your own token',
    });
    expect(await run(context, action('token-other'))).toMatchObject({ code: 'not_own_token' });
    expect(await run(context, attack('token-own', { entry: 'Garras' }))).toMatchObject({
      ok: false,
      code: 'not_a_weapon',
      detail: 'you may only attack with a weapon or a spell of your sheet',
    });
    expect(ran).toStrictEqual([]);
  });

  test('still moves and rolls as before, and nothing else', async () => {
    const { run, ran } = inCombat();
    expect(await run(context, move('token-own'))).toMatchObject({ ok: true });
    expect(await run(context, move('token-other'))).toMatchObject({ code: 'not_own_token' });
    expect(await run(context, roll('char-own'))).toMatchObject({ ok: true });
    expect(await run(context, roll('char-other'))).toMatchObject({ code: 'not_own_character' });
    expect(
      await run(context, {
        id: 'h',
        name: 'set_condition',
        args: { tokenId: 'token-own', conditionId: 'prone', on: true },
      }),
    ).toMatchObject({ code: 'not_a_companion_tool' });
    expect(ran).toHaveLength(2);
  });

  describe('with a spell', () => {
    const cast = (spellId: string): ToolCall => ({
      id: 'c',
      name: 'cast_spell',
      args: { characterId: 'char-own', spellId },
    });
    const save = (tokenId: string, spellId: string): ToolCall => ({
      id: 'f',
      name: 'force_save',
      args: { tokenId, targetIds: ['foe'], spellId },
    });
    const harm = (spellId: string): ToolCall => ({
      id: 'd',
      name: 'apply_damage',
      args: { tokenId: 'foe', dice: '3d4+3', spellId },
    });
    const refused = {
      ok: false,
      code: 'no_spell_cast',
      detail:
        'a spell listed as "whole" is cast by cast_spell alone; for any other, "spellId" must be a cantrip of your sheet or a spell you have cast in this same turn, with cast_spell',
    };

    test.each([
      ['an attack', attack('token-own', { spellId: 'guiding-bolt' })],
      ['a saving throw', save('token-own', 'guiding-bolt')],
      ['damage that always hits', harm('guiding-bolt')],
    ])('makes %s once it has cast it, and not before nor with another', async (_what, call) => {
      const { run, ran } = inCombat();
      expect(await run(context, call)).toMatchObject(refused);
      await run(context, cast('bless'));
      expect(await run(context, call)).toMatchObject(refused);
      await run(context, cast('guiding-bolt'));
      expect(await run(context, call)).toMatchObject({ ok: true });
      expect(ran.at(-1)).toStrictEqual(call);
      expect(ran).toHaveLength(3);
    });

    test('has nothing left to do for one that was cast whole', async () => {
      const whole = restrictToCompanion(
        async (_context, call) => succeed(call, { cast: '{}' }),
        SELF,
        true,
      );
      await whole(context, cast('guiding-bolt'));
      expect(await whole(context, harm('guiding-bolt'))).toMatchObject(refused);
      expect(
        await whole(context, { id: 'h', name: 'heal', args: { tokenId: 'x', dice: '2d8' } }),
      ).toMatchObject({ code: 'no_spell_cast' });
    });

    test('uses a cantrip of its sheet with no casting', async () => {
      const { run } = inCombat({ ...SELF, cantrips: ['sacred-flame'] });
      expect(await run(context, save('token-own', 'sacred-flame'))).toMatchObject({ ok: true });
      expect(await run(context, save('token-own', 'fire-bolt'))).toMatchObject(refused);
    });

    test('does not count one whose casting was refused', async () => {
      const { run } = inCombat(SELF, 'cast_spell');
      await run(context, cast('guiding-bolt'));
      expect(await run(context, harm('guiding-bolt'))).toMatchObject(refused);
    });

    test('forces no save with the token of another', async () => {
      const { run } = inCombat({ ...SELF, cantrips: ['sacred-flame'] });
      expect(await run(context, save('token-other', 'sacred-flame'))).toMatchObject({
        code: 'not_own_token',
        detail: 'you may only act with your own token',
      });
    });
  });

  test('may not do either of them outside a combat', async () => {
    const { run, ran } = setup();
    expect(await run(context, attack('token-own'))).toMatchObject({ code: 'not_a_companion_tool' });
    expect(await run(context, action('token-own'))).toMatchObject({ code: 'not_a_companion_tool' });
    expect(ran).toStrictEqual([]);
  });
});

describe('the spells of a companion', () => {
  const cast = (characterId: string): ToolCall => ({
    id: 'c',
    name: 'cast_spell',
    args: { characterId, spellId: 'cure-wounds' },
  });
  const heal: ToolCall = { id: 'h', name: 'heal', args: { tokenId: 'token-other', dice: '2d8+3' } };

  test('are those of its own character', async () => {
    const { run, ran } = setup();
    expect(await run(context, cast('char-other'))).toMatchObject({
      ok: false,
      code: 'not_own_character',
      detail: 'you may only cast the spells of your own character',
    });
    expect(ran).toStrictEqual([]);
    expect(await run(context, cast('char-own'))).toMatchObject({ ok: true });
  });

  test('heal anybody once each, and nothing heals without one', async () => {
    const { run, ran } = setup();
    const refused = {
      ok: false,
      code: 'no_spell_cast',
      detail:
        'a spell listed as "whole" has healed already with cast_spell alone; any other is cast first, with cast_spell',
    };
    expect(await run(context, search('token-own'))).toMatchObject({ ok: true });
    expect(await run(context, heal)).toMatchObject(refused);
    await run(context, cast('char-own'));
    await run(context, search('token-own'));
    expect(await run(context, heal)).toMatchObject({ ok: true });
    expect(await run(context, heal)).toMatchObject(refused);
    expect(ran.filter(({ name }) => name === 'heal')).toStrictEqual([heal]);
  });

  test('do nothing when they are refused, and a healing that is may be sent again', async () => {
    const answers = [false, true, false, true];
    const run = restrictToCompanion(async (_context, call): Promise<ToolResult> => {
      const ok = answers.shift() as boolean;
      return ok
        ? { id: call.id, name: call.name, ok, data: {} }
        : { id: call.id, name: call.name, ok, code: 'no', data: {} };
    }, SELF);
    await run(context, cast('char-own'));
    expect(await run(context, heal)).toMatchObject({ code: 'no_spell_cast' });
    await run(context, cast('char-own'));
    expect(await run(context, heal)).toMatchObject({ code: 'no' });
    expect(await run(context, heal)).toMatchObject({ ok: true });
  });
});
