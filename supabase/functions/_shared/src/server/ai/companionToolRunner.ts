// Generated from src/server/ai/companionToolRunner.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CompanionSelf } from './companionPorts.ts';
import type { ToolCall } from './gmPorts.ts';
import type { ToolRunner } from './gmToolRunner.ts';
import { fail } from './toolResult.ts';

/** Something a call must hold to be let through, and what the model is told when it does not. */
type Rule = {
  holds(args: ToolCall['args'], self: CompanionSelf): boolean;
  code: string;
  detail: string;
};

const ownToken = (detail: string): Rule => ({
  holds: ({ tokenId }, self) => tokenId === self.tokenId,
  code: 'not_own_token',
  detail,
});

const RULES: ReadonlyMap<string, readonly Rule[]> = new Map([
  ['search', [ownToken('you may only look with your own token')]],
  [
    'move_token',
    [
      ownToken('you may only move your own token'),
      {
        holds: ({ free }) => free === undefined,
        code: 'not_a_walk',
        detail: 'you may only walk, not reposition a token',
      },
      {
        holds: ({ unlock }) => unlock === undefined,
        code: 'door_locked',
        detail: 'only the game master says when a locked door is open',
      },
    ],
  ],
  [
    'cast_spell',
    [
      {
        holds: ({ characterId }, self) => characterId === self.characterId,
        code: 'not_own_character',
        detail: 'you may only cast the spells of your own character',
      },
    ],
  ],
  ['heal', []],
  [
    'request_roll',
    [
      {
        holds: ({ characterId }, self) => characterId === self.characterId,
        code: 'not_own_character',
        detail: 'you may only roll for your own character',
      },
    ],
  ],
]);

const ownAct = ownToken('you may only act with your own token');

const COMBAT_RULES: ReadonlyMap<string, readonly Rule[]> = new Map([
  ...RULES,
  ['take_action', [ownAct]],
  [
    'attack',
    [
      ownAct,
      {
        holds: ({ weaponId, spellId }) => weaponId !== undefined || spellId !== undefined,
        code: 'not_a_weapon',
        detail: 'you may only attack with a weapon or a spell of your sheet',
      },
    ],
  ],
  ['force_save', [ownAct]],
  ['apply_damage', []],
]);

const NO_SPELL_CAST = 'cast the spell that heals first, with cast_spell';
const NOT_CAST =
  '"spellId" must be a cantrip of your sheet or a spell you have cast in this same turn, with cast_spell';

/** The tools that do to others what a spell does. */
const HARMS = ['attack', 'force_save', 'apply_damage'];

/**
 * Lets through only moves and searches of the companion's own token, rolls for its own character and, in a combat, its own
 * attacks with a weapon of its sheet and plain actions, its own spells, what those it has cast and its cantrips do to
 * others, and one healing for each of them, whatever
 * catalogue the turn was given; the rest never reach the use cases. What
 * passes is run as it is for the game master, so the rules still decide whether a move is legal.
 */
export function restrictToCompanion(
  run: ToolRunner,
  self: CompanionSelf,
  inCombat = false,
): ToolRunner {
  const allowed = inCombat ? COMBAT_RULES : RULES;
  let cast = false;
  const ready = new Set(self.cantrips);
  return async (context, call) => {
    const rules = allowed.get(call.name);
    if (!rules) {
      return fail(
        call,
        'not_a_companion_tool',
        {},
        'you may only move your token, look around, roll for yourself and cast your spells',
      );
    }
    const broken = rules.find(({ holds }) => !holds(call.args, self));
    if (broken) return fail(call, broken.code, {}, broken.detail);
    if (call.name === 'heal' && !cast) return fail(call, 'no_spell_cast', {}, NO_SPELL_CAST);
    const { spellId } = call.args;
    const harms = HARMS.includes(call.name) && call.args.weaponId === undefined;
    if (harms && !ready.has(spellId as string)) return fail(call, 'no_spell_cast', {}, NOT_CAST);
    const result = await run(context, call);
    if (result.ok && call.name === 'cast_spell') {
      cast = true;
      ready.add(spellId as string);
    }
    if (result.ok && call.name === 'heal') cast = false;
    return result;
  };
}
