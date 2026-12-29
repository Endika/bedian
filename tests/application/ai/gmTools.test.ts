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
  DAMAGE_TYPES,
  MAX_AMOUNT,
  MAX_LIST_ITEMS,
  MAX_QUANTITY,
  MAX_TEXT_LENGTH,
} from '../../../src/application/ai/toolSpec';
import { validateToolCall } from '../../../src/application/ai/validateToolCall';
import { full } from './contextFixtures';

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
      'heal',
      'cast_spell',
      'take_action',
      'attack',
      'force_save',
      'apply_damage',
    ]);
    expect(COMPANION_COMBAT_TOOLS[0]).toBe(COMPANION_TOOLS[0]);
    expect(byName('take_action')).toBe(GM_TOOLS.find((tool) => tool.name === 'take_action'));
  });

  const own = (name: string, sent: unknown) =>
    validateToolCall({ id: 'c1', name, arguments: sent }, COMPANION_COMBAT_TOOLS);
  const foe = { tokenId: 't1', targetId: 't2' };
  const bolt = {
    spellId: 'guiding-bolt',
    bonus: 7,
    damage: '4d6',
    damageType: 'radiant',
    range: 'ranged',
  };

  test.each([
    ['a weapon', 'attack', { ...foe, weaponId: 'mace' }],
    ['a spell that strikes', 'attack', { ...foe, ...bolt }],
    [
      'a spell that asks for a save',
      'force_save',
      { tokenId: 't1', targetIds: ['t2'], spellId: 'sacred-flame', abilityId: 'dex', dc: 15 },
    ],
    [
      'a spell whose dice always hit',
      'apply_damage',
      { tokenId: 't2', dice: '3d4+3', damageType: 'force', spellId: 'magic-missile' },
    ],
  ])('takes %s', (_what, name, sent) => {
    expect(own(name, sent)).toStrictEqual({ ok: true, call: { id: 'c1', name, args: sent } });
  });

  test('takes a weapon whose range is told too, which its sheet settles', () => {
    expect(own('attack', { ...foe, weaponId: 'mace', range: 'melee' })).toMatchObject({
      ok: true,
      call: { args: { ...foe, weaponId: 'mace' } },
    });
  });

  test.each([
    ['an attack that names no spell', 'attack', { ...foe, ...bolt, spellId: undefined }],
    ['an attack with an entry of a stat block', 'attack', { ...foe, entry: 'Garras' }],
    [
      'a save that names no spell',
      'force_save',
      { tokenId: 't1', targetIds: ['t2'], abilityId: 'dex', dc: 15 },
    ],
    [
      'a save with no difficulty',
      'force_save',
      { tokenId: 't1', targetIds: ['t2'], spellId: 'sacred-flame' },
    ],
    [
      'damage that names no spell',
      'apply_damage',
      { tokenId: 't2', dice: '3d4+3', damageType: 'force' },
    ],
    [
      'damage with no dice',
      'apply_damage',
      { tokenId: 't2', damageType: 'force', spellId: 'magic-missile' },
    ],
  ])('refuses %s', (_what, name, sent) => {
    expect(own(name, JSON.parse(JSON.stringify(sent)))).toMatchObject({ ok: false });
  });

  test('tells how each of them is used with a spell', () => {
    for (const name of ['attack', 'force_save', 'apply_damage']) {
      expect(byName(name)?.description).toContain('"spellId"');
    }
    expect(byName('attack')?.args.spellId?.description).toContain('one you have just cast');
  });
});

describe('the catalogue of a companion', () => {
  test('is the game master’s own move_token, search, request_roll, heal and cast_spell, and nothing else', () => {
    expect(COMPANION_TOOLS.map((tool) => tool.name)).toStrictEqual([
      'move_token',
      'search',
      'request_roll',
      'heal',
      'cast_spell',
    ]);
    const heal = COMPANION_TOOLS[3];
    expect(heal?.args).toMatchObject({ tokenId: { required: true }, dice: { required: true } });
    expect(heal?.args).not.toHaveProperty('amount');
    expect(heal).not.toHaveProperty('exactlyOne');
    expect(Object.keys(COMPANION_TOOLS[0]?.args ?? {})).toStrictEqual([
      'tokenId',
      'x',
      'y',
      'near',
    ]);
    expect(COMPANION_TOOLS[1]).toBe(GM_TOOLS[1]);
    expect(COMPANION_TOOLS[2]).toBe(GM_TOOLS[2]);
  });

  test('never offers a rest in a combat, to a companion, nor leaves it out of what may be approved', () => {
    const rest = GM_TOOLS.find((tool) => tool.name === 'rest');
    expect(rest).toBeDefined();
    expect(GM_COMBAT_TOOLS).not.toContain(rest);
    expect(COMPANION_TOOLS).not.toContain(rest);
    expect(COMPANION_COMBAT_TOOLS).not.toContain(rest);
    expect(GM_PROPOSABLE_TOOLS).toContain(rest);
    expect(GM_PROPOSABLE_TOOLS.map((tool) => tool.name)).toStrictEqual([
      ...GM_COMBAT_TOOLS.map((tool) => tool.name).filter(
        (name) =>
          ![
            'cast_spell',
            'end_concentration',
            'lasting_effect',
            'recover_magic',
            'use_sorcery_points',
            'take_item',
            'change_coins',
            'end_turn',
          ].includes(name),
      ),
      'rest',
      'cast_spell',
      'end_concentration',
      'lasting_effect',
      'heal_with_feature',
      'recover_magic',
      'use_sorcery_points',
      'give_item',
      'take_item',
      'change_coins',
      'give_homebrew',
    ]);
  });

  test('lets something be used up or paid in a combat, such as a potion or a ransom, but nothing be given', () => {
    const names = GM_COMBAT_TOOLS.map((tool) => tool.name);
    expect(names).toContain('take_item');
    expect(names).toContain('change_coins');
    expect(names).not.toContain('give_item');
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
    const who = { characterId: 'k' };
    expect(args('use_sorcery_points', { ...who, makeSlot: 5 })).toMatchObject({ makeSlot: 5 });
    expect(args('use_sorcery_points', { ...who, burnSlot: 9 })).toMatchObject({ burnSlot: 9 });
    expect(args('use_sorcery_points', { ...who, metamagic: 'a' })).toMatchObject({
      metamagic: 'a',
    });
    expect(error('use_sorcery_points', who)).toContain('"metamagic"');
    expect(error('use_sorcery_points', { ...who, makeSlot: 1, burnSlot: 1 })).toBeTruthy();
    expect(error('use_sorcery_points', { ...who, makeSlot: 6 })).toContain('"makeSlot"');
    expect(error('use_sorcery_points', { ...who, makeSlot: 0 })).toContain('"makeSlot"');
    expect(error('use_sorcery_points', { ...who, burnSlot: 10 })).toContain('"burnSlot"');
    expect(error('use_sorcery_points', { ...who, burnSlot: 0 })).toContain('"burnSlot"');
    const coins = { characterId: 'k', currency: 'gp' };
    expect(args('change_coins', { ...coins, amount: -10_000 })).toMatchObject({ amount: -10_000 });
    expect(error('change_coins', { ...coins, amount: -10_001 })).toContain('"amount"');
    expect(error('change_coins', { ...coins, amount: 10_001 })).toContain('"amount"');
  });

  test('has the side a place is left by, or that there is none', () => {
    const placeId = 'c0000000-0000-4000-8000-000000000001';
    expect(error('go_to_place', { placeId })).toBe('go_to_place: missing argument "leaveBy"');
    expect(args('go_to_place', { placeId, leaveBy: 'south' }).leaveBy).toBe('south');
    expect(args('go_to_place', { placeId, leaveBy: 'inside' }).leaveBy).toBe('inside');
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

  test('offers to begin a combat both in and out of one, and to a companion never', () => {
    const start = GM_TOOLS.find((tool) => tool.name === 'start_combat');
    expect(GM_TOOLS_IN_PLAY).toContain(start);
    expect(GM_COMBAT_TOOLS).toContain(start);
    expect(COMPANION_TOOLS.map((tool) => tool.name)).not.toContain('start_combat');
    expect(COMPANION_COMBAT_TOOLS.map((tool) => tool.name)).not.toContain('start_combat');
  });

  test('never offers a tool that only a combat is for when there is none', () => {
    const names = GM_TOOLS_IN_PLAY.map((tool) => tool.name);
    for (const name of ['attack', 'force_save', 'take_action', 'end_turn', 'end_combat']) {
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
      'apply_damage',
      'heal',
      'break_wall',
      'touch',
      'set_condition',
      'stabilize',
      'creature_roll',
      'attack',
      'force_save',
      'take_action',
      'end_turn',
      'spawn_token',
      'reveal',
      'start_combat',
      'end_combat',
      'go_to_place',
      'rest',
      'cast_spell',
      'end_concentration',
      'lasting_effect',
      'heal_with_feature',
      'recover_magic',
      'use_sorcery_points',
      'give_item',
      'take_item',
      'change_coins',
      'give_homebrew',
    ]);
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

  test('arguments must be an object, and none at all counts as empty', () => {
    for (const bad of ['x', 3, ['a'], true]) {
      expect(error('end_combat', bad)).toBe('end_combat: arguments must be an object');
    }
    expect(args('end_combat', undefined)).toStrictEqual({});
    expect(args('end_combat', null)).toStrictEqual({});
    expect(args('end_combat', {})).toStrictEqual({});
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
  const roll = (reason: unknown) =>
    call('request_roll', { characterId: 'c', dice: '1d20', reason });

  test('is trimmed and limited to its length', () => {
    expect(
      args('request_roll', { characterId: 'c', dice: '1d20', reason: ' Perception ' }),
    ).toStrictEqual({
      characterId: 'c',
      dice: '1d20',
      reason: 'Perception',
    });
    expect(roll('a'.repeat(MAX_TEXT_LENGTH)).ok).toBe(true);
    expect(
      error('request_roll', {
        characterId: 'c',
        dice: '1d20',
        reason: 'a'.repeat(MAX_TEXT_LENGTH + 1),
      }),
    ).toBe('request_roll: "reason" must be a non-empty text of at most 200 characters');
    expect(roll(' ').ok).toBe(false);
    expect(roll('').ok).toBe(false);
    expect(roll(null).ok).toBe(false);
    expect(roll('a‮b').ok).toBe(false);
    expect(roll('a\nb').ok).toBe(false);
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
    expect(error('request_roll', { characterId: 'c', dice: 'sword', reason: 'r' })).toBe(
      'request_roll: "dice" must be valid dice notation such as 1d20+3 (syntax)',
    );
    expect(error('request_roll', { characterId: 'c', dice: '101d6', reason: 'r' })).toBe(
      'request_roll: "dice" must be valid dice notation such as 1d20+3 (too_many_dice)',
    );
    expect(error('request_roll', { characterId: 'c', dice: 20, reason: 'r' })).toBe(
      'request_roll: "dice" must be valid dice notation such as 1d20+3',
    );
  });
});

describe('enums', () => {
  test('visibility is public, gm or self', () => {
    for (const visibility of ['public', 'gm', 'self']) {
      expect(
        args('request_roll', { characterId: 'c', dice: '1d4', reason: 'r', visibility }),
      ).toHaveProperty('visibility', visibility);
    }
    expect(
      error('request_roll', { characterId: 'c', dice: '1d4', reason: 'r', visibility: 'all' }),
    ).toBe('request_roll: "visibility" must be one of public, gm, self');
    expect(
      error('request_roll', { characterId: 'c', dice: '1d4', reason: 'r', visibility: 1 }),
    ).toBe('request_roll: "visibility" must be one of public, gm, self');
  });

  test('who shows up in the story is a neutral or a foe, made from a creature or from none', () => {
    const base = { side: 'foe', label: 'L', x: 0, y: 0 };
    expect(args('spawn_token', base)).toStrictEqual(base);
    expect(args('spawn_token', { ...base, creature: 'Bandido' })).toHaveProperty(
      'creature',
      'Bandido',
    );
    expect(args('spawn_token', { ...base, side: 'neutral' })).toHaveProperty('side', 'neutral');
    expect(error('spawn_token', { ...base, side: 'party' })).toBe(
      'spawn_token: "side" must be one of neutral, foe',
    );
    const tool = GM_TOOLS.find(({ name }) => name === 'spawn_token');
    expect(GM_TOOLS_IN_PLAY).toContain(tool);
    expect(GM_COMBAT_TOOLS).toContain(tool);
    expect(COMPANION_COMBAT_TOOLS).not.toContain(tool);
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

  test('refuses a cell with only one of its coordinates', () => {
    expect(error('move_token', { tokenId: 't', x: 1 })).toBe(REFUSAL);
    expect(error('move_token', { tokenId: 't', y: 1 })).toBe(REFUSAL);
  });

  test('refuses both ways at once, or a coordinate next to a token to stand beside', () => {
    expect(error('move_token', { tokenId: 't', x: 1, y: 2, near: 'a' })).toBe(REFUSAL);
    expect(error('move_token', { tokenId: 't', x: 1, near: 'a' })).toBe(REFUSAL);
    expect(error('move_token', { tokenId: 't', y: 1, near: 'a' })).toBe(REFUSAL);
  });

  test('leaves out what the weapon or the entry of an attack already settles', () => {
    const who = { tokenId: 't', targetId: 'u' };
    const swing = { ...who, weaponId: 'quarterstaff' };
    const claws = { ...who, entry: 'Garras' };
    expect(args('attack', { ...swing, entry: 'Bastón', range: 'melee' })).toStrictEqual(swing);
    expect(args('attack', { ...claws, range: 'melee' })).toStrictEqual(claws);
  });

  test('still names a bad value before the groups', () => {
    expect(error('move_token', { tokenId: 't', near: 4 })).toBe(
      'move_token: "near" must be a non-empty id of at most 64 characters',
    );
  });
});

describe('the damage type of a call', () => {
  test('is one of the rules by its id, for its name in another language meets no defence', () => {
    expect([...DAMAGE_TYPES].sort()).toStrictEqual(full.damageTypes.map(({ id }) => id).sort());
    const hurt = (damageType: string) => ({ tokenId: 't', amount: 3, damageType });
    expect(error('apply_damage', hurt('fuego'))).toContain('"damageType"');
    expect(args('apply_damage', hurt('fire'))).toStrictEqual(hurt('fire'));
  });
});
