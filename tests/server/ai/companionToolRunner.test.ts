import { describe, expect, test } from 'vitest';
import { restrictToCompanion } from '../../../src/server/ai/companionToolRunner';
import type { ToolCall } from '../../../src/server/ai/gmPorts';
import type { ToolContext, ToolResult } from '../../../src/server/ai/gmToolRunner';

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

  test('taking the party to a place is not for a companion and is not run', async () => {
    const { run, ran } = setup();
    const result = await run(context, { id: 'g', name: 'go_to_place', args: { placeId: 'p' } });
    expect(result).toMatchObject({ ok: false, code: 'not_a_companion_tool' });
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

  test('a rest is not for a companion and is not run, in a combat or out of one', async () => {
    const rest: ToolCall = { id: 'z', name: 'rest', args: { kind: 'long', day: 4 } };
    const { run, ran } = setup();
    expect(await run(context, rest)).toMatchObject({ ok: false, code: 'not_a_companion_tool' });
    const fighting = restrictToCompanion(
      async (_context, call): Promise<ToolResult> => {
        ran.push(call);
        return { id: call.id, name: call.name, ok: true, data: {} };
      },
      SELF,
      true,
    );
    expect(await fighting(context, rest)).toMatchObject({
      ok: false,
      code: 'not_a_companion_tool',
    });
    expect(ran).toStrictEqual([]);
  });

  test('any other tool is refused and not run, even if the turn was given a wider catalogue', async () => {
    const { run, ran } = setup();
    const heal: ToolCall = { id: 'h', name: 'heal', args: { tokenId: 'token-own' } };
    expect(await run(context, heal)).toStrictEqual({
      id: 'h',
      name: 'heal',
      ok: false,
      code: 'not_a_companion_tool',
      data: {},
      detail: 'you may only move your token, look around and roll for yourself',
    });
    expect(ran).toStrictEqual([]);
  });
});

describe('a companion in a combat', () => {
  const inCombat = () => {
    const ran: ToolCall[] = [];
    const run = restrictToCompanion(
      async (_context, call): Promise<ToolResult> => {
        ran.push(call);
        return { id: call.id, name: call.name, ok: true, data: {} };
      },
      SELF,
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
      detail: 'you may only attack with a weapon of your sheet',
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
      await run(context, { id: 'h', name: 'heal', args: { tokenId: 'token-own', amount: 3 } }),
    ).toMatchObject({ code: 'not_a_companion_tool' });
    expect(ran).toHaveLength(2);
  });

  test('may not do either of them outside a combat', async () => {
    const { run, ran } = setup();
    expect(await run(context, attack('token-own'))).toMatchObject({ code: 'not_a_companion_tool' });
    expect(await run(context, action('token-own'))).toMatchObject({ code: 'not_a_companion_tool' });
    expect(ran).toStrictEqual([]);
  });
});
