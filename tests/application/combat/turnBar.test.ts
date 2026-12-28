import { describe, expect, test } from 'vitest';
import type { CombatEntry, Resources } from '../../../src/application/combat/CombatGateway';
import { type BarInputs, turnBar } from '../../../src/application/combat/turnBar';
import type { FeatureLeft } from '../../../src/domain/character/ClassFeatures';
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
  features: [],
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

  test('not the person when the slot in turn is not theirs', () => {
    expect(turnBar(own({ mine: false }), inputs())).toBeNull();
  });

  test('not the game master for a slot played by a player or the AI, nor anyone else for the game master’s', () => {
    const player = own({ mine: false, controller: 'player' });
    const companion = own({ mine: false, controller: 'companion' });
    const gm = own({ mine: false, controller: 'gm' });
    expect(turnBar(player, inputs({ isGm: true }))).toBeNull();
    expect(turnBar(companion, inputs({ isGm: true }))).toBeNull();
    expect(turnBar(gm, inputs({ isGm: false }))).toBeNull();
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
    expect(turnBar(view, inputs({ unit: 'm' }))?.movement).toBe('Quedan 4,5 m');
    expect(turnBar(view, inputs({ unit: 'ft' }))?.movement).toBe('Quedan 15 pies');
  });

  test('tells the whole movement while none is gone', () => {
    const view = own({ resources: resources({ movementFeet: 30, movementLeftFeet: 30 }) });
    expect(turnBar(view, inputs())?.movement).toBe('Mueve 9 m');
  });

  test('says one may still move once the action and its attacks are gone', () => {
    const note = (changes: Partial<Resources>) =>
      turnBar(own({ resources: resources(changes) }), inputs())?.note;
    expect(note({ action: false, attacksLeft: 0, movementLeftFeet: 5 })).toBe(
      'Aún puedes moverte.',
    );
    expect(note({ action: false, attacksLeft: 0, movementLeftFeet: 0 })).toBeNull();
    expect(note({ action: false, attacksLeft: 1, features: [] })).toBeNull();
    expect(note({ action: true, attacksLeft: 0, features: [] })).toBeNull();
  });

  test('tells only what is spent of the action, the bonus action and the reaction', () => {
    const view = own({ resources: resources({ action: false, bonus: true, reaction: false }) });
    expect(turnBar(view, inputs())?.spent).toStrictEqual([
      { id: 'action', text: 'Acción gastada' },
      { id: 'reaction', text: 'Reacción gastada' },
    ]);
    const rest = own({ resources: resources({ bonus: false }) });
    expect(turnBar(rest, inputs())?.spent).toStrictEqual([
      { id: 'bonus', text: 'Adicional gastada' },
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
    const actions = turnBar(spent, inputs({ tokens: [prone] }))?.actions ?? [];
    expect(actions.map(({ id }) => id)).toStrictEqual(['stand']);
    expect(actions[0]?.why).toBe('No queda movimiento para levantarse.');
    const some = own({ resources: resources({ movementLeftFeet: 5, action: false }) });
    expect(turnBar(some, inputs({ tokens: [prone] }))?.actions[0]?.why).toBeNull();
  });
});

describe('the attacks of the turn', () => {
  const sheet = (changes: Partial<ReturnType<typeof boardToken>> = {}) =>
    inputs({ tokens: [boardToken({ id: 't1', label: 'Aria', characterId: 'c1', ...changes })] });

  test('say how many are left, or nothing when it is only the one of the action', () => {
    const left = (attacksLeft: number, action = true) =>
      turnBar(own({ resources: resources({ attacksLeft, action }) }), inputs())?.attacks;
    expect(left(1)).toBeNull();
    expect(left(1, false)).toBe('Queda 1 ataque');
    expect(left(2)).toBe('Quedan 2 ataques');
    expect(left(0)).toBeNull();
  });

  test('«Atacar» is for a creature with a sheet, with the action or with attacks left of one begun', () => {
    const attack = (changes: Partial<Resources>) =>
      turnBar(own({ resources: resources(changes) }), sheet())?.attack;
    expect(turnBar(own(), inputs())?.attack).toBe(false);
    expect(attack({ action: true, attacksLeft: 0, features: [] })).toBe(true);
    expect(attack({ action: false, attacksLeft: 1, features: [] })).toBe(true);
    expect(attack({ action: false, attacksLeft: 0, features: [] })).toBe(false);
  });
});

describe('a slot in which the first creature has spent its turn', () => {
  const spent = resources({ action: false, movementLeftFeet: 0, attacksLeft: 0, features: [] });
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

  test('takes the actions from the first and leaves the second its action and its movement', () => {
    expect(gm('t2')?.actions).toStrictEqual([]);
    expect(gm('t3')?.actions.map(({ why }) => why)).toStrictEqual([null, null, null]);
    expect(gm('t3')?.movement).toBe('Quedan 6 m');
    expect(gm('t2')?.movement).toBe('Sin movimiento');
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

describe('the features of its class', () => {
  const counted = (id: FeatureLeft['id'], economy: FeatureLeft['economy'], left: number) => ({
    id,
    economy,
    uses: { left, max: 2 },
  });
  const wind = counted('second-wind', 'bonus', 2);
  const surge = counted('action-surge', 'none', 1);
  const channel = counted('channel-divinity', 'action', 1);
  const rage = counted('rage', 'bonus', 1);
  const dash = { id: 'bonus-dash', economy: 'bonus', uses: null } as const;
  const hurt = { ...aria, hpCurrent: 4, hpMax: 12 };
  const offered = (changes: Partial<Resources>, token = hurt) =>
    turnBar(own({ resources: resources(changes) }), inputs({ tokens: [token] }))?.actions.filter(
      ({ id }) => !['dash', 'disengage', 'dodge'].includes(id),
    );
  const why = (feature: FeatureLeft, changes: Partial<Resources> = {}, token = hurt) =>
    offered({ features: [feature], ...changes }, token)?.[0]?.why;
  const spent = { action: false, attacksLeft: 0 };

  test('are offered with the uses left, when they are counted', () => {
    expect(offered({ features: [wind, dash] })).toStrictEqual([
      {
        id: 'second-wind',
        label: 'Tomar aliento (2)',
        act: { kind: 'action', action: 'second-wind' },
        why: null,
      },
      {
        id: 'bonus-dash',
        label: 'Esprintar (adicional)',
        act: { kind: 'action', action: 'bonus-dash' },
        why: null,
      },
    ]);
    expect(offered({})).toStrictEqual([]);
    expect([why(surge, spent), why(channel), why(rage)]).toStrictEqual([null, null, null]);
  });

  test('say whom they touch, and how much they may give', () => {
    const hands = { id: 'lay-on-hands', economy: 'bonus', uses: { left: 7, max: 15 } } as const;
    const cure = { id: 'cure-poison', economy: 'bonus', uses: { left: 1, max: 3 } } as const;
    expect(offered({ features: [hands, cure] })).toMatchObject([
      { label: 'Imponer las manos (7)', touch: { needs: 'hurt', pool: 7 } },
      { label: 'Quitar veneno (1)', touch: { needs: 'poisoned', pool: null } },
    ]);
    expect(offered({ features: [wind] })?.[0]).not.toHaveProperty('touch');
  });

  test('strike a creature, and what is left of a flurry needs neither action', () => {
    const flurry = { id: 'flurry-of-blows', economy: 'bonus', uses: { left: 2, max: 2 } } as const;
    const blow = { id: 'flurry-strike', economy: 'none', uses: { left: 1, max: 2 } } as const;
    expect(offered({ features: [flurry, blow], bonus: false })).toMatchObject([
      { why: 'La acción adicional ya está gastada.', touch: { needs: 'strike', pool: null } },
      { label: 'Otro golpe (1)', why: null, touch: { needs: 'strike' } },
    ]);
    expect(why(blow, { action: true, attacksLeft: 1 })).toBeNull();
  });

  test('breathe at a creature in place of an attack, and add to a blow with nothing to choose', () => {
    for (const id of ['breath-cone', 'breath-line'] as const) {
      const breath = counted(id, 'action', 2);
      expect(offered({ features: [breath] })?.[0]?.touch).toStrictEqual({
        needs: 'strike',
        pool: null,
      });
      expect(why(breath)).toBeNull();
      expect(why(breath, { action: false, attacksLeft: 1 })).toBeNull();
      expect(why(breath, { action: true, attacksLeft: 0 })).toBeNull();
      expect(why(breath, spent)).toBe('La acción ya está gastada.');
    }
    const burn = counted('fires-burn', 'none', 2);
    expect(offered({ features: [burn], ...spent })?.[0]).toStrictEqual({
      id: 'fires-burn',
      label: 'Abrasión del fuego (2)',
      act: { kind: 'action', action: 'fires-burn' },
      why: null,
    });
  });

  test('offer a Reckless Attack while there is an action to attack with', () => {
    const reckless = { id: 'reckless-attack', economy: 'none', uses: null } as const;
    expect(why(reckless)).toBeNull();
    expect(why(reckless, spent)).toBe('La acción ya está gastada.');
  });

  test('say why they cannot be used now', () => {
    const none = 'No quedan usos: vuelven al descansar.';
    const early = 'Todavía te queda la acción: gástala antes.';
    const noBonus = 'La acción adicional ya está gastada.';
    const whole = { ...hurt, hpCurrent: 12 };
    expect(why({ ...wind, uses: { left: 0, max: 2 } })).toBe(none);
    expect(why(wind, { bonus: false })).toBe(noBonus);
    expect(why(dash, { bonus: false })).toBe(noBonus);
    expect(why(wind, {}, whole)).toBe('No le falta ningún punto de golpe.');
    expect(why(dash, {}, whole)).toBeNull();
    expect(why(surge, { action: true, attacksLeft: 0 })).toBe(early);
    expect(why(surge, { action: false, attacksLeft: 1 })).toBe(early);
    expect(why(channel, spent)).toBe('La acción ya está gastada.');
    expect(why(channel, { bonus: false })).toBeNull();
    expect(why(rage, {}, { ...hurt, conditions: ['raging'] })).toBe('Ya lo tiene en marcha.');
    const innate = counted('innate-sorcery', 'bonus', 1);
    expect(why(innate, {}, { ...hurt, conditions: ['raging'] })).toBeNull();
    expect(why(innate, {}, { ...hurt, conditions: ['innate-sorcery'] })).toBe(
      'Ya lo tiene en marcha.',
    );
    expect(why(dash, {}, { ...hurt, conditions: ['raging'] })).toBeNull();
  });
});
