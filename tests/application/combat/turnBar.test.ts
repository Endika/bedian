import { describe, expect, test } from 'vitest';
import type { CombatEntry, Resources } from '../../../src/application/combat/CombatGateway';
import { type BarInputs, turnBar } from '../../../src/application/combat/turnBar';
import { combatView, entry } from '../../fakes/fakeCombatGateway';
import { boardToken } from '../../server/board/boardFixtures';

const resources = (changes: Partial<Resources> = {}): Resources => ({
  movementFeet: 30,
  movementLeftFeet: 20,
  action: true,
  bonus: true,
  reaction: true,
  holdReaction: false,
  threats: [],
  attacksLeft: 1,
  ...changes,
});

const aria = boardToken({ id: 't1', label: 'Aria' });
const goblin = boardToken({ id: 't2', label: 'Goblin 1', side: 'foe' });
const goblinB = boardToken({ id: 't3', label: 'Goblin 2', side: 'foe' });

const inputs = (changes: Partial<BarInputs> = {}): BarInputs => ({
  tokens: [aria, goblin, goblinB],
  chosenId: null,
  selectedId: null,
  isGm: false,
  unit: 'm',
  ...changes,
});

const own = (changes: Partial<CombatEntry> = {}) =>
  combatView([
    entry({
      current: true,
      mine: true,
      tokenIds: ['t1'],
      resources: resources(),
      ...changes,
    }),
  ]);

describe('who has a bar', () => {
  test('nobody without a combat or a turn', () => {
    expect(turnBar(null, inputs())).toBeNull();
    expect(
      turnBar(combatView([entry({ mine: true, resources: resources() })]), inputs()),
    ).toBeNull();
  });

  test('the person whose creature has the turn', () => {
    expect(turnBar(own(), inputs())?.actor).toBe(aria);
  });

  test('not the person when the slot in turn is not theirs', () => {
    expect(turnBar(own({ mine: false }), inputs())).toBeNull();
  });

  test('not the person when the server did not tell what is left', () => {
    expect(turnBar(own({ resources: null }), inputs())).toBeNull();
  });

  test('the game master, for a slot the game master plays', () => {
    const view = own({ mine: false, controller: 'gm', tokenIds: ['t2'] });
    expect(turnBar(view, inputs({ isGm: true }))?.actor.label).toBe('Goblin 1');
  });

  test('not the game master for a slot played by a player or the AI, nor anyone else for the game master’s', () => {
    const player = own({ mine: false, controller: 'player' });
    const companion = own({ mine: false, controller: 'companion' });
    const gm = own({ mine: false, controller: 'gm' });
    expect(turnBar(player, inputs({ isGm: true }))).toBeNull();
    expect(turnBar(companion, inputs({ isGm: true }))).toBeNull();
    expect(turnBar(gm, inputs({ isGm: false }))).toBeNull();
  });

  test('not when the board shows no creature of the slot', () => {
    expect(turnBar(own({ tokenIds: ['gone'] }), inputs())).toBeNull();
    expect(turnBar(own({ tokenIds: [] }), inputs())).toBeNull();
  });
});

describe('the creature that acts in a slot of several', () => {
  const pack = own({ mine: false, controller: 'gm', tokenIds: ['t2', 't3'] });

  test('is the first one by default, and the slot is listed', () => {
    const bar = turnBar(pack, inputs({ isGm: true }));
    expect(bar?.actor.id).toBe('t2');
    expect(bar?.slot).toStrictEqual([
      { id: 't2', name: 'Goblin 1' },
      { id: 't3', name: 'Goblin 2' },
    ]);
  });

  test('is the token selected on the board, if it is of the slot', () => {
    expect(turnBar(pack, inputs({ isGm: true, selectedId: 't3' }))?.actor.id).toBe('t3');
    expect(turnBar(pack, inputs({ isGm: true, selectedId: 't1' }))?.actor.id).toBe('t2');
  });

  test('is the one the person chose in the bar before the selected one', () => {
    const chosen = turnBar(pack, inputs({ isGm: true, chosenId: 't2', selectedId: 't3' }));
    expect(chosen?.actor.id).toBe('t2');
  });

  test('is the first when the one chosen is not of the slot any more', () => {
    expect(turnBar(pack, inputs({ isGm: true, chosenId: 't1' }))?.actor.id).toBe('t2');
  });

  test('skips what the board does not show', () => {
    const some = own({ mine: false, controller: 'gm', tokenIds: ['gone', 't3'] });
    expect(turnBar(some, inputs({ isGm: true }))?.slot).toStrictEqual([
      { id: 't3', name: 'Goblin 2' },
    ]);
  });
});

describe('what is left of the turn', () => {
  test('tells the movement in the unit of the campaign', () => {
    const view = own({ resources: resources({ movementFeet: 30, movementLeftFeet: 15 }) });
    expect(turnBar(view, inputs({ unit: 'm' }))?.movement).toBe('Movimiento: 4,5 m de 9 m');
    expect(turnBar(view, inputs({ unit: 'ft' }))?.movement).toBe('Movimiento: 15 pies de 30 pies');
  });

  test('tells the action, the bonus action and the reaction as free or spent', () => {
    const view = own({ resources: resources({ action: false, bonus: true, reaction: false }) });
    expect(turnBar(view, inputs())?.economy).toStrictEqual([
      { id: 'action', spent: true, text: 'Acción: gastada' },
      { id: 'bonus', spent: false, text: 'Adicional: libre' },
      { id: 'reaction', spent: true, text: 'Reacción: gastada' },
    ]);
  });
});

describe('what can be done', () => {
  test('dash, disengage and dodge, free while there is an action', () => {
    const { actions } = turnBar(own(), inputs()) ?? { actions: [] };
    expect(actions).toStrictEqual([
      { id: 'dash', label: 'Esprintar', act: { kind: 'action', action: 'dash' }, why: null },
      {
        id: 'disengage',
        label: 'Destrabarse',
        act: { kind: 'action', action: 'disengage' },
        why: null,
      },
      { id: 'dodge', label: 'Esquivar', act: { kind: 'action', action: 'dodge' }, why: null },
    ]);
  });

  test('none of them once the action is spent, each saying why', () => {
    const view = own({ resources: resources({ action: false, bonus: true }) });
    const { actions } = turnBar(view, inputs()) ?? { actions: [] };
    expect(actions.map(({ why }) => why)).toStrictEqual([
      'Ya se ha gastado la acción de este turno.',
      'Ya se ha gastado la acción de este turno.',
      'Ya se ha gastado la acción de este turno.',
    ]);
  });

  test('standing up only when the creature is prone, first of all', () => {
    const prone = boardToken({ id: 't1', label: 'Aria', conditions: ['prone'] });
    const { actions } = turnBar(own(), inputs({ tokens: [prone] })) ?? { actions: [] };
    expect(actions.map(({ id }) => id)).toStrictEqual(['stand', 'dash', 'disengage', 'dodge']);
    expect(actions[0]).toStrictEqual({
      id: 'stand',
      label: 'Levantarse',
      act: { kind: 'action', action: 'stand' },
      why: null,
    });
  });

  test('standing up needs some movement left, and the action is not needed', () => {
    const prone = boardToken({ id: 't1', label: 'Aria', conditions: ['prone'] });
    const spent = own({ resources: resources({ movementLeftFeet: 0, action: false }) });
    const [stand, dash] = turnBar(spent, inputs({ tokens: [prone] }))?.actions ?? [];
    expect(stand?.why).toBe('No queda movimiento para levantarse.');
    expect(dash?.why).toBe('Ya se ha gastado la acción de este turno.');
    const some = own({ resources: resources({ movementLeftFeet: 5, action: false }) });
    expect(turnBar(some, inputs({ tokens: [prone] }))?.actions[0]?.why).toBeNull();
  });

  test('the prone one is the creature that acts, not another of the slot', () => {
    const prone = boardToken({ id: 't3', label: 'Goblin 2', conditions: ['prone'] });
    const pack = own({ mine: false, controller: 'gm', tokenIds: ['t2', 't3'] });
    const base = inputs({ isGm: true, tokens: [goblin, prone] });
    expect(turnBar(pack, base)?.actions.map(({ id }) => id)).not.toContain('stand');
    expect(turnBar(pack, { ...base, chosenId: 't3' })?.actions.map(({ id }) => id)).toContain(
      'stand',
    );
  });
});

describe('the attacks of the turn', () => {
  const sheet = (changes: Partial<ReturnType<typeof boardToken>> = {}) =>
    inputs({ tokens: [boardToken({ id: 't1', label: 'Aria', characterId: 'c1', ...changes })] });

  test('say how many are left, or nothing when none is', () => {
    const left = (attacksLeft: number) =>
      turnBar(own({ resources: resources({ attacksLeft }) }), inputs())?.attacks;
    expect(left(1)).toBe('Queda 1 ataque');
    expect(left(2)).toBe('Quedan 2 ataques');
    expect(left(0)).toBeNull();
  });

  test('«Atacar» is for a creature with a sheet, and not for one without', () => {
    expect(turnBar(own(), sheet())?.attack).toStrictEqual({ why: null });
    expect(turnBar(own(), inputs())?.attack).toBeNull();
  });

  test('«Atacar» is free with the action, or with attacks left of one begun', () => {
    const attack = (changes: Partial<Resources>) =>
      turnBar(own({ resources: resources(changes) }), sheet())?.attack?.why;
    expect(attack({ action: true, attacksLeft: 0 })).toBeNull();
    expect(attack({ action: false, attacksLeft: 1 })).toBeNull();
    expect(attack({ action: false, attacksLeft: 0 })).toBe(
      'No te quedan acción ni ataques en este turno.',
    );
  });
});

describe('a slot in which the first creature has spent its turn', () => {
  const spent = resources({ action: false, movementLeftFeet: 0, attacksLeft: 0 });
  const pack = combatView([
    entry({
      current: true,
      mine: false,
      controller: 'gm',
      tokenIds: ['t2', 't3'],
      resources: spent,
      creatures: [
        { tokenId: 't2', resources: spent },
        { tokenId: 't3', resources: resources() },
      ],
    }),
  ]);
  const gm = (chosenId: string) => turnBar(pack, inputs({ isGm: true, chosenId }));

  test('blocks the first and leaves the second its action and its movement', () => {
    expect(gm('t2')?.actions.map(({ why }) => why)).not.toContain(null);
    expect(gm('t3')?.actions.map(({ why }) => why)).toStrictEqual([null, null, null]);
    expect(gm('t3')?.movement).toBe('Movimiento: 6 m de 9 m');
    expect(gm('t2')?.movement).toBe('Movimiento: 0 m de 9 m');
  });

  test('has no bar for a creature the server does not list', () => {
    const unlisted = combatView([
      entry({
        current: true,
        mine: true,
        tokenIds: ['t1'],
        resources: resources(),
        creatures: [],
      }),
    ]);
    expect(turnBar(unlisted, inputs())).toBeNull();
  });
});
