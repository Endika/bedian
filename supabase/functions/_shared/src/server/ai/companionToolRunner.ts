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
        holds: ({ weaponId }) => typeof weaponId === 'string',
        code: 'not_a_weapon',
        detail: 'you may only attack with a weapon of your sheet',
      },
    ],
  ],
]);

/**
 * Lets through only moves and searches of the companion's own token, rolls for its own character and, in a combat, its own
 * attacks with a weapon of its sheet and plain actions, whatever
 * catalogue the turn was given; the rest never reach the use cases. What
 * passes is run as it is for the game master, so the rules still decide whether a move is legal.
 */
export function restrictToCompanion(
  run: ToolRunner,
  self: CompanionSelf,
  inCombat = false,
): ToolRunner {
  const allowed = inCombat ? COMBAT_RULES : RULES;
  return async (context, call) => {
    const rules = allowed.get(call.name);
    if (!rules) {
      return fail(
        call,
        'not_a_companion_tool',
        {},
        'you may only move your token, look around and roll for yourself',
      );
    }
    const broken = rules.find(({ holds }) => !holds(call.args, self));
    return broken ? fail(call, broken.code, {}, broken.detail) : run(context, call);
  };
}
