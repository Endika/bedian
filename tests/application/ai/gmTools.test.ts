import { describe, expect, test } from 'vitest';
import {
  COMPANION_COMBAT_TOOLS,
  COMPANION_TOOLS,
  GM_COMBAT_TOOLS,
  GM_PROPOSABLE_TOOLS,
  GM_TOOLS,
  GM_TOOLS_IN_PLAY,
} from '../../../src/application/ai/gmTools';
import {
  type GmTool,
  MAX_AMOUNT,
  MAX_LIST_ITEMS,
  MAX_QUANTITY,
  MAX_TEXT_LENGTH,
  MAX_XP,
} from '../../../src/application/ai/toolSpec';
import { validateToolCall } from '../../../src/application/ai/validateToolCall';

const call = (name: string, args: unknown) =>
  validateToolCall({ id: 'c1', name, arguments: args }, GM_TOOLS);
const error = (name: string, args: unknown) => {
  const verdict = call(name, args);
  if (verdict.ok) throw new Error('expected a refusal');
  expect(verdict.callId).toBe('c1');
  return verdict.error;
};
const args = (name: string, sent: unknown) => {
  const verdict = call(name, sent);
  if (!verdict.ok) throw new Error(verdict.error);
  expect(verdict.call.id).toBe('c1');
  expect(verdict.call.name).toBe(name);
  return verdict.call.args;
};

describe('the catalogue of a companion in a combat', () => {
  const byName = (name: string) => COMPANION_COMBAT_TOOLS.find((tool) => tool.name === name);

  test('is its own and adds an attack with a weapon and the plain actions', () => {
    expect(COMPANION_COMBAT_TOOLS.map((tool) => tool.name)).toStrictEqual([
      'move_token',
      'search',
      'request_roll',
      'take_action',
      'attack',
    ]);
    expect(COMPANION_COMBAT_TOOLS[0]).toBe(COMPANION_TOOLS[0]);
    expect(byName('take_action')).toBe(GM_TOOLS.find((tool) => tool.name === 'take_action'));
  });

  test('has an attack that asks for a weapon of the sheet, and nothing made up', () => {
    const attack = byName('attack');
    expect(Object.keys(attack?.args ?? {}).sort()).toStrictEqual([
      'economy',
      'targetId',
      'tokenId',
      'weaponId',
    ]);
    expect(attack?.args.weaponId).toMatchObject({ required: true });
    expect(attack).not.toHaveProperty('exactlyOne');
    const call = (args: object) =>
      validateToolCall({ id: 'c', name: 'attack', arguments: args }, COMPANION_COMBAT_TOOLS);
    expect(call({ tokenId: 't', targetId: 'u', weaponId: 'w' })).toMatchObject({ ok: true });
    expect(call({ tokenId: 't', targetId: 'u' })).toMatchObject({ ok: false });
    expect(call({ tokenId: 't', targetId: 'u', weaponId: 'w', bonus: 3 })).toMatchObject({
      ok: false,
    });
    expect(call({ tokenId: 't', targetId: 'u', entry: 'Garras' })).toMatchObject({ ok: false });
  });
});

describe('the catalogue of a companion', () => {
  test('is the game master’s own move_token, search and request_roll, and nothing else', () => {
    expect(COMPANION_TOOLS.map((tool) => tool.name)).toStrictEqual([
      'move_token',
      'search',
      'request_roll',
    ]);
    expect(COMPANION_TOOLS[1]).toBe(GM_TOOLS[1]);
    expect(COMPANION_TOOLS[2]).toBe(GM_TOOLS[2]);
  });

  test('walks only: its move_token has no free placement, which the game master’s has for repositioning', () => {
    const [mine, theirs] = [COMPANION_TOOLS[0], GM_TOOLS[0]];
    expect(Object.keys(mine?.args ?? {})).toStrictEqual(['tokenId', 'x', 'y', 'near']);
    expect(Object.keys(theirs?.args ?? {})).toStrictEqual(['tokenId', 'x', 'y', 'near', 'free']);
    expect(mine?.exactlyOne).toBe(theirs?.exactlyOne);
    expect(mine?.description).not.toContain('"free"');
    expect(theirs?.description.startsWith(mine?.description ?? '')).toBe(true);
    expect(theirs?.description).toContain(
      'only to reposition a token that stands where it should not',
    );
    expect(theirs?.description).toContain('never for normal movement');
    const verdict = validateToolCall(
      { id: 'c1', name: 'move_token', arguments: { tokenId: 't', x: 1, y: 1, free: true } },
      COMPANION_TOOLS,
    );
    expect(verdict).toStrictEqual({
      ok: false,
      callId: 'c1',
      error: 'move_token: unexpected argument "free"',
    });
    expect(args('move_token', { tokenId: 't', x: 1, y: 1, free: true })).toStrictEqual({
      tokenId: 't',
      x: 1,
      y: 1,
      free: true,
    });
    expect(error('move_token', { tokenId: 't', x: 1, y: 1, free: 'yes' })).toBe(
      'move_token: "free" must be true or false',
    );
  });

  test('offers the game master only the tools the server can carry out yet, when there is no combat', () => {
    expect(GM_TOOLS_IN_PLAY.map((tool) => tool.name)).toStrictEqual([
      'move_token',
      'search',
      'request_roll',
      'apply_damage',
      'heal',
      'set_condition',
      'stabilize',
      'creature_roll',
      'reveal',
      'start_combat',
      'go_to_place',
      'rest',
      'cast_spell',
      'give_item',
      'take_item',
      'change_coins',
      'give_homebrew',
    ]);
    expect(GM_TOOLS_IN_PLAY[0]).toBe(GM_TOOLS[0]);
    expect(GM_TOOLS_IN_PLAY[10]).toBe(GM_TOOLS.find((tool) => tool.name === 'go_to_place'));
    expect(GM_TOOLS_IN_PLAY[11]).toBe(GM_TOOLS.find((tool) => tool.name === 'rest'));
  });

  test('never offers a rest in a combat, to a companion, nor leaves it out of what may be approved', () => {
    const rest = GM_TOOLS.find((tool) => tool.name === 'rest');
    expect(rest).toBeDefined();
    expect(GM_COMBAT_TOOLS).not.toContain(rest);
    expect(COMPANION_TOOLS).not.toContain(rest);
    expect(COMPANION_COMBAT_TOOLS).not.toContain(rest);
    expect(GM_PROPOSABLE_TOOLS).toContain(rest);
    expect(GM_PROPOSABLE_TOOLS.map((tool) => tool.name)).toStrictEqual([
      ...GM_COMBAT_TOOLS.map((tool) => tool.name).filter((name) => name !== 'cast_spell'),
      'rest',
      'cast_spell',
      'give_item',
      'take_item',
      'change_coins',
      'give_homebrew',
    ]);
  });

  test('an item the game master makes has a bonus the rules know, and says how it lasts', () => {
    const base = { characterId: 'k', name: 'Colmillo', baseItemId: 'scimitar', purpose: 'Un don' };
    expect(args('give_homebrew', { ...base, attackBonus: 3 })).toMatchObject({ attackBonus: 3 });
    for (const [name, wrong] of [
      ['attackBonus', 0],
      ['attackBonus', 4],
      ['armorBonus', 0],
      ['armorBonus', 4],
      ['advantageSave', 'luck'],
      ['uses', 'weekly'],
      ['charges', 0],
      ['charges', 21],
      ['whenSpent', 'explodes'],
      ['name', 'a'.repeat(81)],
      ['words', 'a'.repeat(301)],
      ['purpose', ''],
    ] as const) {
      expect(error('give_homebrew', { ...base, [name]: wrong })).toContain(`"${name}" must be`);
    }
  });

  test('what goes in or out of a bag is an item of the rules or a thing of the story, never both', () => {
    for (const tool of ['give_item', 'take_item']) {
      expect(args(tool, { characterId: 'k', name: 'Llave' })).toMatchObject({ name: 'Llave' });
      expect(error(tool, { characterId: 'k' })).toContain('"itemId"');
      expect(error(tool, { characterId: 'k', itemId: 'rope', name: 'Llave' })).toContain('"name"');
      expect(error(tool, { characterId: 'k', name: 'a'.repeat(81) })).toContain('"name"');
    }
    const spell = { characterId: 'k', spellId: 'shield' };
    expect(args('cast_spell', { ...spell, level: 9 })).toMatchObject({ level: 9 });
    expect(error('cast_spell', { ...spell, level: 0 })).toContain('"level"');
    expect(error('cast_spell', { ...spell, level: 10 })).toContain('"level"');
    const coins = { characterId: 'k', currency: 'gp' };
    expect(args('change_coins', { ...coins, amount: -10_000 })).toMatchObject({ amount: -10_000 });
    expect(error('change_coins', { ...coins, amount: -10_001 })).toContain('"amount"');
    expect(error('change_coins', { ...coins, amount: 10_001 })).toContain('"amount"');
  });

  test('a rest is a kind, the day it is seen on, the days it lasts and whether it was interrupted, and no other number', () => {
    expect(args('rest', { kind: 'short', day: 4 })).toStrictEqual({ kind: 'short', day: 4 });
    expect(args('rest', { kind: 'long', day: 4, interrupted: true })).toStrictEqual({
      kind: 'long',
      day: 4,
      interrupted: true,
    });
    expect(error('rest', {})).toBe('rest: missing argument "kind"');
    expect(error('rest', { kind: 'long' })).toBe('rest: missing argument "day"');
    expect(error('rest', { kind: 'restless', day: 4 })).toBe(
      'rest: "kind" must be one of short, long, sleepless',
    );
    expect(error('rest', { kind: 'long', day: 4, interrupted: 'yes' })).toBe(
      'rest: "interrupted" must be true or false',
    );
    expect(error('rest', { kind: 'long', day: 4, hitPoints: 10 })).toBe(
      'rest: unexpected argument "hitPoints"',
    );
    expect(args('rest', { kind: 'sleepless', day: 4, days: 30 })).toStrictEqual({
      kind: 'sleepless',
      day: 4,
      days: 30,
    });
    expect(error('rest', { kind: 'long', day: 4, days: 31 })).toContain('"days"');
    expect(error('rest', { kind: 'long', day: 4, days: 0 })).toContain('"days"');
  });

  test('offers in a combat the same and what only a combat is for, and may begin one or add to it', () => {
    expect(GM_COMBAT_TOOLS.map((tool) => tool.name)).toStrictEqual([
      'move_token',
      'search',
      'request_roll',
      'apply_damage',
      'heal',
      'set_condition',
      'stabilize',
      'creature_roll',
      'attack',
      'force_save',
      'take_action',
      'reveal',
      'start_combat',
      'end_combat',
      'go_to_place',
      'cast_spell',
    ]);
    expect(GM_COMBAT_TOOLS.find((tool) => tool.name === 'attack')).toBe(
      GM_TOOLS.find((tool) => tool.name === 'attack'),
    );
  });

  test('offers to begin a combat both in and out of one, and to a companion never', () => {
    const start = GM_TOOLS.find((tool) => tool.name === 'start_combat');
    expect(GM_TOOLS_IN_PLAY).toContain(start);
    expect(GM_COMBAT_TOOLS).toContain(start);
    expect(COMPANION_TOOLS.map((tool) => tool.name)).not.toContain('start_combat');
    expect(COMPANION_COMBAT_TOOLS.map((tool) => tool.name)).not.toContain('start_combat');
  });

  test('never offers a tool that only a combat is for when there is none', () => {
    const names = GM_TOOLS_IN_PLAY.map((tool) => tool.name);
    for (const name of ['attack', 'force_save', 'take_action', 'end_combat']) {
      expect(names).not.toContain(name);
    }
  });
});

describe('the catalogue', () => {
  test('has the tools of the spec, in order', () => {
    expect(GM_TOOLS.map((tool) => tool.name)).toStrictEqual([
      'move_token',
      'search',
      'request_roll',
      'roll_passive',
      'apply_damage',
      'heal',
      'set_condition',
      'stabilize',
      'creature_roll',
      'attack',
      'force_save',
      'take_action',
      'update_sheet',
      'spawn_token',
      'remove_token',
      'reveal',
      'start_combat',
      'end_combat',
      'go_to_place',
      'rest',
      'grant_xp',
      'cast_spell',
      'give_item',
      'take_item',
      'change_coins',
      'give_homebrew',
    ]);
  });

  test('describes every tool and argument for the model', () => {
    for (const tool of GM_TOOLS) {
      expect(tool.description.length).toBeGreaterThan(10);
      for (const spec of Object.values(tool.args))
        expect(spec.description.length).toBeGreaterThan(3);
    }
  });

  test('which arguments each tool takes and needs', () => {
    const shape = Object.fromEntries(
      GM_TOOLS.map((tool) => [
        tool.name,
        Object.entries(tool.args).map(
          ([name, spec]) => `${name}${spec.required ? '' : '?'}:${spec.type}`,
        ),
      ]),
    );
    expect(shape).toStrictEqual({
      move_token: ['tokenId:id', 'x?:integer', 'y?:integer', 'near?:id', 'free?:boolean'],
      search: ['tokenId:id'],
      request_roll: ['characterId:id', 'dice:dice', 'reason:text', 'visibility?:enum'],
      roll_passive: ['dice:dice', 'reason:text', 'visibility?:enum'],
      apply_damage: ['tokenId:id', 'amount:integer', 'damageType?:text'],
      heal: ['tokenId:id', 'amount:integer'],
      set_condition: ['tokenId:id', 'conditionId:id', 'on:boolean'],
      stabilize: ['tokenId:id'],
      creature_roll: ['tokenId:id', 'dice:dice', 'reason:text', 'visibility?:enum'],
      attack: [
        'tokenId:id',
        'targetId:id',
        'entry?:text',
        'weaponId?:id',
        'bonus?:integer',
        'damage?:text',
        'damageType?:text',
        'range?:enum',
        'economy?:enum',
      ],
      force_save: [
        'tokenId:id',
        'targetIds:ids',
        'entry?:text',
        'abilityId?:enum',
        'dc?:integer',
        'damage?:text',
        'damageType?:text',
        'halfOnSuccess?:boolean',
        'conditionId?:id',
        'areaShape?:enum',
        'areaX?:integer',
        'areaY?:integer',
        'areaFeet?:integer',
        'aimX?:integer',
        'aimY?:integer',
        'economy?:enum',
      ],
      take_action: ['tokenId:id', 'action:enum', 'economy?:enum'],
      update_sheet: ['characterId:id', 'field:text', 'value:scalar'],
      spawn_token: [
        'side:enum',
        'label:text',
        'x:integer',
        'y:integer',
        'monsterId?:id',
        'hidden?:boolean',
      ],
      remove_token: ['tokenId:id'],
      reveal: ['tokenId:id'],
      start_combat: ['tokenIds:ids', 'surprised?:ids'],
      end_combat: [],
      go_to_place: ['placeId:id'],
      rest: ['kind:enum', 'day:integer', 'days?:integer', 'interrupted?:boolean'],
      grant_xp: ['amount:integer', 'characterIds?:ids'],
      cast_spell: ['characterId:id', 'spellId:id', 'level?:integer'],
      give_item: ['characterId:id', 'itemId?:id', 'name?:text', 'quantity?:integer'],
      take_item: ['characterId:id', 'itemId?:id', 'name?:text', 'quantity?:integer'],
      change_coins: ['characterId:id', 'amount:integer', 'currency:id'],
      give_homebrew: [
        'characterId:id',
        'name:text',
        'madeFrom?:enum',
        'baseItemId:id',
        'attackBonus?:integer',
        'damageDice?:text',
        'damageType?:id',
        'damageAgainst?:id',
        'armorBonus?:integer',
        'healingDice?:text',
        'resistance?:id',
        'advantageSkill?:id',
        'advantageSave?:enum',
        'words?:text',
        'inReturn?:text',
        'uses?:enum',
        'charges?:integer',
        'whenSpent?:enum',
        'purpose:text',
      ],
    });
  });
});

describe('validating a call', () => {
  test('a valid call comes back typed, with its id', () => {
    expect(
      validateToolCall(
        { id: 'x9', name: 'move_token', arguments: { tokenId: 't1', x: 3, y: 4 } },
        GM_TOOLS,
      ),
    ).toStrictEqual({
      ok: true,
      call: { id: 'x9', name: 'move_token', args: { tokenId: 't1', x: 3, y: 4 } },
    });
  });

  test('refuses a tool that is not in the catalogue', () => {
    expect(error('fireball', {})).toBe('unknown tool "fireball"');
    expect(error('toString', {})).toBe('unknown tool "toString"');
    const only: GmTool[] = [{ name: 'end_combat', description: 'x', args: {} }];
    expect(validateToolCall({ id: 'c1', name: 'heal', arguments: {} }, only)).toStrictEqual({
      ok: false,
      callId: 'c1',
      error: 'unknown tool "heal"',
    });
  });

  test('arguments must be an object, and none at all counts as empty', () => {
    for (const bad of ['x', 3, ['a'], true]) {
      expect(error('end_combat', bad)).toBe('end_combat: arguments must be an object');
    }
    expect(args('end_combat', undefined)).toStrictEqual({});
    expect(args('end_combat', null)).toStrictEqual({});
    expect(args('end_combat', {})).toStrictEqual({});
  });

  test('refuses an argument the tool does not have, including inherited names', () => {
    expect(error('end_combat', { force: true })).toBe('end_combat: unexpected argument "force"');
    expect(error('remove_token', { tokenId: 't', extra: 1 })).toBe(
      'remove_token: unexpected argument "extra"',
    );
    expect(error('remove_token', { tokenId: 't', toString: 1 })).toBe(
      'remove_token: unexpected argument "toString"',
    );
  });

  test('refuses a missing required argument, first in schema order', () => {
    expect(error('move_token', {})).toBe('move_token: missing argument "tokenId"');
    expect(error('go_to_place', {})).toBe('go_to_place: missing argument "placeId"');
    expect(error('remove_token', { toString: 1 })).toBe(
      'remove_token: unexpected argument "toString"',
    );
  });

  test('a required argument is not satisfied by an inherited name', () => {
    const tool: GmTool[] = [
      {
        name: 't',
        description: 'x',
        args: Object.fromEntries([
          ['constructor', { type: 'boolean', description: 'd', required: true }],
        ]),
      },
    ];
    expect(validateToolCall({ id: 'c1', name: 't', arguments: {} }, tool)).toStrictEqual({
      ok: false,
      callId: 'c1',
      error: 't: missing argument "constructor"',
    });
  });

  test('optional arguments may be left out or undefined, but null is wrong', () => {
    expect(args('give_item', { characterId: 'c', itemId: 'i' })).toStrictEqual({
      characterId: 'c',
      itemId: 'i',
    });
    expect(args('give_item', { characterId: 'c', itemId: 'i', quantity: undefined })).toStrictEqual(
      {
        characterId: 'c',
        itemId: 'i',
      },
    );
    expect(error('give_item', { characterId: 'c', itemId: 'i', quantity: null })).toBe(
      'give_item: "quantity" must be an integer from 1 to 999',
    );
  });

  test('reports the first wrong argument', () => {
    expect(error('move_token', { tokenId: 4, x: 'a', y: 1 })).toBe(
      'move_token: "tokenId" must be a non-empty id of at most 64 characters',
    );
  });
});

describe('ids', () => {
  const heal = (tokenId: unknown) => call('heal', { tokenId, amount: 1 });

  test('are trimmed, non-empty and at most 64 characters', () => {
    expect(args('heal', { tokenId: '  t1 ', amount: 1 })).toStrictEqual({
      tokenId: 't1',
      amount: 1,
    });
    expect(heal('a'.repeat(64)).ok).toBe(true);
    expect(heal('a'.repeat(65)).ok).toBe(false);
    expect(heal(`${'a'.repeat(64)} `).ok).toBe(true);
    expect(heal('').ok).toBe(false);
    expect(heal('  ').ok).toBe(false);
    expect(heal(7).ok).toBe(false);
    expect(heal('a\u0000b').ok).toBe(false);
  });
});

describe('integers', () => {
  test('coordinates run from 0 to 59', () => {
    const move = (x: unknown) => call('move_token', { tokenId: 't', x, y: 0 });
    expect(move(0).ok).toBe(true);
    expect(move(59).ok).toBe(true);
    expect(error('move_token', { tokenId: 't', x: -1, y: 0 })).toBe(
      'move_token: "x" must be an integer from 0 to 59',
    );
    expect(error('move_token', { tokenId: 't', x: 60, y: 0 })).toBe(
      'move_token: "x" must be an integer from 0 to 59',
    );
    expect(error('move_token', { tokenId: 't', x: 0, y: 60 })).toBe(
      'move_token: "y" must be an integer from 0 to 59',
    );
  });

  test('refuse fractions, strings, NaN and infinity', () => {
    for (const x of [1.5, '3', Number.NaN, Number.POSITIVE_INFINITY, null, true]) {
      expect(call('move_token', { tokenId: 't', x, y: 0 }).ok).toBe(false);
    }
  });

  test('amounts, experience and quantities have their own bounds', () => {
    const damage = (amount: number) => call('apply_damage', { tokenId: 't', amount }).ok;
    expect([damage(0), damage(1), damage(MAX_AMOUNT), damage(MAX_AMOUNT + 1)]).toStrictEqual([
      false,
      true,
      true,
      false,
    ]);
    const heal = (amount: number) => call('heal', { tokenId: 't', amount }).ok;
    expect([heal(0), heal(1), heal(MAX_AMOUNT), heal(MAX_AMOUNT + 1)]).toStrictEqual([
      false,
      true,
      true,
      false,
    ]);
    const xp = (amount: number) => call('grant_xp', { amount }).ok;
    expect([xp(0), xp(1), xp(MAX_XP), xp(MAX_XP + 1)]).toStrictEqual([false, true, true, false]);
    const item = (quantity: number) =>
      call('give_item', { characterId: 'c', itemId: 'i', quantity }).ok;
    expect([item(0), item(1), item(MAX_QUANTITY), item(MAX_QUANTITY + 1)]).toStrictEqual([
      false,
      true,
      true,
      false,
    ]);
  });
});

describe('text', () => {
  const roll = (reason: unknown) => call('roll_passive', { dice: '1d20', reason });

  test('is trimmed and limited to its length', () => {
    expect(args('roll_passive', { dice: '1d20', reason: ' Perception ' })).toStrictEqual({
      dice: '1d20',
      reason: 'Perception',
    });
    expect(roll('a'.repeat(MAX_TEXT_LENGTH)).ok).toBe(true);
    expect(error('roll_passive', { dice: '1d20', reason: 'a'.repeat(MAX_TEXT_LENGTH + 1) })).toBe(
      'roll_passive: "reason" must be a non-empty text of at most 200 characters',
    );
    expect(roll(' ').ok).toBe(false);
    expect(roll('').ok).toBe(false);
    expect(roll(null).ok).toBe(false);
    expect(roll('a‮b').ok).toBe(false);
    expect(roll('a\nb').ok).toBe(false);
  });

  test('labels and damage types stop at 40 characters', () => {
    const spawn = (label: string) => call('spawn_token', { side: 'foe', label, x: 1, y: 1 }).ok;
    expect([spawn('a'.repeat(40)), spawn('a'.repeat(41))]).toStrictEqual([true, false]);
    const damage = (damageType: string) =>
      call('apply_damage', { tokenId: 't', amount: 1, damageType }).ok;
    expect([damage('a'.repeat(40)), damage('a'.repeat(41))]).toStrictEqual([true, false]);
    const field = (name: string) =>
      call('update_sheet', { characterId: 'c', field: name, value: 1 }).ok;
    expect([field('a'.repeat(40)), field('a'.repeat(41))]).toStrictEqual([true, false]);
  });
});

describe('dice', () => {
  test('uses the notation of the dice domain', () => {
    expect(
      args('request_roll', { characterId: 'c', dice: '2d20kh1+5', reason: 'r' }),
    ).toStrictEqual({
      characterId: 'c',
      dice: '2d20kh1+5',
      reason: 'r',
    });
  });

  test('refuses bad notation with its reason', () => {
    expect(error('roll_passive', { dice: 'sword', reason: 'r' })).toBe(
      'roll_passive: "dice" must be valid dice notation such as 1d20+3 (syntax)',
    );
    expect(error('roll_passive', { dice: '101d6', reason: 'r' })).toBe(
      'roll_passive: "dice" must be valid dice notation such as 1d20+3 (too_many_dice)',
    );
    expect(error('roll_passive', { dice: 20, reason: 'r' })).toBe(
      'roll_passive: "dice" must be valid dice notation such as 1d20+3',
    );
  });
});

describe('enums, booleans and scalars', () => {
  test('visibility is public, gm or self', () => {
    for (const visibility of ['public', 'gm', 'self']) {
      expect(args('roll_passive', { dice: '1d4', reason: 'r', visibility })).toHaveProperty(
        'visibility',
        visibility,
      );
    }
    expect(error('roll_passive', { dice: '1d4', reason: 'r', visibility: 'all' })).toBe(
      'roll_passive: "visibility" must be one of public, gm, self',
    );
    expect(error('roll_passive', { dice: '1d4', reason: 'r', visibility: 1 })).toBe(
      'roll_passive: "visibility" must be one of public, gm, self',
    );
  });

  test('the side of a spawned token is one of the four sides', () => {
    for (const side of ['party', 'foe', 'neutral', 'ambient']) {
      expect(call('spawn_token', { side, label: 'L', x: 0, y: 0 }).ok).toBe(true);
    }
    expect(error('spawn_token', { side: 'ally', label: 'L', x: 0, y: 0 })).toBe(
      'spawn_token: "side" must be one of party, foe, neutral, ambient',
    );
  });

  test('hidden is a real boolean', () => {
    const base = { side: 'foe', label: 'L', x: 0, y: 0 };
    expect(args('spawn_token', { ...base, hidden: false, monsterId: 'goblin' })).toStrictEqual({
      ...base,
      hidden: false,
      monsterId: 'goblin',
    });
    expect(error('spawn_token', { ...base, hidden: 'yes' })).toBe(
      'spawn_token: "hidden" must be true or false',
    );
  });

  test('a sheet value is text, a finite number or a boolean', () => {
    const value = (v: unknown) => call('update_sheet', { characterId: 'c', field: 'f', value: v });
    expect(
      args('update_sheet', { characterId: 'c', field: 'f', value: ' poisoned ' }),
    ).toHaveProperty('value', 'poisoned');
    expect(args('update_sheet', { characterId: 'c', field: 'f', value: 0 })).toHaveProperty(
      'value',
      0,
    );
    expect(args('update_sheet', { characterId: 'c', field: 'f', value: false })).toHaveProperty(
      'value',
      false,
    );
    expect(value('a'.repeat(MAX_TEXT_LENGTH)).ok).toBe(true);
    for (const bad of [
      'a'.repeat(MAX_TEXT_LENGTH + 1),
      '',
      null,
      {},
      [],
      Number.NaN,
      Number.POSITIVE_INFINITY,
    ]) {
      expect(error('update_sheet', { characterId: 'c', field: 'f', value: bad })).toBe(
        'update_sheet: "value" must be a text, a finite number or true or false',
      );
    }
  });
});

describe('lists of ids', () => {
  test('hold between one and thirty trimmed ids', () => {
    expect(args('start_combat', { tokenIds: [' a ', 'b'] })).toStrictEqual({
      tokenIds: ['a', 'b'],
    });
    expect(call('start_combat', { tokenIds: Array(MAX_LIST_ITEMS).fill('a') }).ok).toBe(true);
    const message = 'start_combat: "tokenIds" must be a list of 1 to 30 ids';
    expect(error('start_combat', { tokenIds: Array(MAX_LIST_ITEMS + 1).fill('a') })).toBe(message);
    expect(error('start_combat', { tokenIds: [] })).toBe(message);
    expect(error('start_combat', { tokenIds: 'a' })).toBe(message);
    expect(error('start_combat', { tokenIds: ['a', 4] })).toBe(message);
    expect(error('start_combat', { tokenIds: ['a', ''] })).toBe(message);
  });

  test('experience may go to the whole party or to a list', () => {
    expect(args('grant_xp', { amount: 50 })).toStrictEqual({ amount: 50 });
    expect(args('grant_xp', { amount: 50, characterIds: ['c1'] })).toStrictEqual({
      amount: 50,
      characterIds: ['c1'],
    });
  });
});

describe('a tool whose arguments come in groups', () => {
  const REFUSAL = 'move_token: send "x" and "y" or "near", not a mix';

  test('takes a cell or a token to stand beside', () => {
    expect(args('move_token', { tokenId: 't', x: 1, y: 2 })).toStrictEqual({
      tokenId: 't',
      x: 1,
      y: 2,
    });
    expect(args('move_token', { tokenId: 't', near: 'sarcophagus' })).toStrictEqual({
      tokenId: 't',
      near: 'sarcophagus',
    });
  });

  test('refuses a call that sends neither', () => {
    expect(error('move_token', { tokenId: 't' })).toBe(REFUSAL);
  });

  test('refuses a cell with only one of its coordinates', () => {
    expect(error('move_token', { tokenId: 't', x: 1 })).toBe(REFUSAL);
    expect(error('move_token', { tokenId: 't', y: 1 })).toBe(REFUSAL);
  });

  test('refuses both ways at once, or a coordinate next to a token to stand beside', () => {
    expect(error('move_token', { tokenId: 't', x: 1, y: 2, near: 'a' })).toBe(REFUSAL);
    expect(error('move_token', { tokenId: 't', x: 1, near: 'a' })).toBe(REFUSAL);
    expect(error('move_token', { tokenId: 't', y: 1, near: 'a' })).toBe(REFUSAL);
  });

  test('still names a bad value before the groups', () => {
    expect(error('move_token', { tokenId: 't', near: 4 })).toBe(
      'move_token: "near" must be a non-empty id of at most 64 characters',
    );
  });
});
