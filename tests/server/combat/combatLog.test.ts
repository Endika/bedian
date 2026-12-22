import { describe, expect, test } from 'vitest';
import type { BoardToken } from '../../../src/domain/board/BoardToken';
import {
  areaLines,
  attackLines,
  checkLines,
  effectLines,
  saveLines,
} from '../../../src/server/combat/combatLog';
import { boardToken } from '../board/boardFixtures';

const ACTOR = { kind: 'ai_gm' } as const;
const roll = { id: 'r1', spec: '1d20+4', total: 17, natural: 13 };
const nextId = async () => 'twin-1';

const seen = (over: Partial<BoardToken> = {}) =>
  boardToken({ id: 't-seen', side: 'foe', visibleToParty: true, label: 'Orco', ...over });
const party = (over: Partial<BoardToken> = {}) =>
  boardToken({ id: 't-party', side: 'party', label: 'Aldara', ...over });
const unseen = (over: Partial<BoardToken> = {}) =>
  boardToken({
    id: 't-unseen',
    side: 'foe',
    hidden: true,
    visibleToParty: true,
    label: 'Sombra',
    ...over,
  });

const forGm = (events: { visibility: string; body: Readonly<Record<string, unknown>> }[]) =>
  events.find(({ visibility }) => visibility === 'gm')?.body;
const forGroup = (events: { visibility: string; body: Readonly<Record<string, unknown>> }[]) =>
  events.find(({ visibility }) => visibility === 'all')?.body;

describe('effectLines', () => {
  const damage = { what: 'damage', amount: 3, damageTypeId: null } as const;

  test('names who did it to the game master, and to the group when it sees them', async () => {
    const lines = await effectLines(ACTOR, damage, seen(), party(), nextId);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      visibility: 'all',
      body: { who: { token_id: 't-seen' }, by: { token_id: 't-party', name: 'Aldara' } },
    });
  });

  test('tells the group of a creature it does not see only if it sees who did it', async () => {
    const lines = await effectLines(ACTOR, damage, unseen(), party(), nextId);
    expect(forGm(lines)).toMatchObject({
      who: { token_id: 't-unseen' },
      by: { token_id: 't-party' },
    });
    expect(forGroup(lines)).toMatchObject({ who: null, by: { token_id: 't-party' } });
  });

  test('leaves out who did it when the group does not see them, and says nothing of the hurt it does not see either', async () => {
    const lines = await effectLines(ACTOR, damage, seen(), unseen(), nextId);
    expect(forGm(lines)).toMatchObject({ by: { token_id: 't-unseen', name: 'Sombra' } });
    expect(forGroup(lines)).toMatchObject({ who: { token_id: 't-seen' }, by: null });
  });

  test('writes no `by` when nobody did it, and a single line for the game master when the group sees nobody', async () => {
    const [line, ...rest] = await effectLines(ACTOR, damage, unseen(), null, nextId);
    expect(rest).toStrictEqual([]);
    expect(line).toMatchObject({ visibility: 'gm' });
    expect(line?.body).not.toHaveProperty('by');
    const open = await effectLines(ACTOR, damage, seen(), null, nextId);
    expect(open[0]?.body).not.toHaveProperty('by');
  });
});

describe('attackLines', () => {
  const facts = {
    roll,
    label: 'Garras',
    range: 'melee',
    against: 15,
    outcome: 'hit',
    damage: null,
    damageTypeId: null,
    groupKnowsResult: true,
  } as const;

  test('names attacker and target to the group, as far as it sees them', async () => {
    const lines = await attackLines(ACTOR, facts, seen(), party(), nextId);
    expect(forGroup(lines)).toMatchObject({
      who: { token_id: 't-seen' },
      target: { token_id: 't-party' },
    });
  });

  test('gives the name of the attack only of an attacker that is what it looks', async () => {
    const plain = await attackLines(ACTOR, facts, seen(), party(), nextId);
    expect(forGroup(plain)).toMatchObject({ label: 'Garras' });
    const covered = await attackLines(
      ACTOR,
      facts,
      seen({ cover: { label: 'Aldeano', side: 'neutral', portrait: null } }),
      party(),
      nextId,
    );
    expect(forGroup(covered)).not.toHaveProperty('label');
    expect(forGm(covered)).toMatchObject({ label: 'Garras' });
  });

  test('gives the armour class only of a creature of the party', async () => {
    const against = await attackLines(ACTOR, facts, seen(), party(), nextId);
    expect(forGroup(against)).toMatchObject({ against: 15 });
    const foe = await attackLines(ACTOR, facts, party(), seen(), nextId);
    expect(forGroup(foe)).not.toHaveProperty('against');
    expect(forGm(foe)).toMatchObject({ against: 15 });
  });
});

describe('the damage type of an attack line', () => {
  const facts = {
    roll,
    label: 'Rayo',
    range: 'ranged',
    against: 15,
    outcome: 'miss',
    damage: null,
    damageTypeId: 'fire',
    groupKnowsResult: true,
  } as const;

  test('is written when the attack missed, to the master and to the group that knows its name', async () => {
    const lines = await attackLines(ACTOR, facts, seen(), party(), nextId);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.body).toMatchObject({
      damage_type_id: 'fire',
      label: 'Rayo',
      outcome: 'miss',
    });
    expect(lines[0]?.body).not.toHaveProperty('damage');
  });

  test('is told by the same rule as the name: not by a creature that is not what it looks, nor by one that is not seen', async () => {
    const covered = await attackLines(
      ACTOR,
      facts,
      seen({ cover: { label: 'Aldeano', side: 'neutral', portrait: null } }),
      party(),
      nextId,
    );
    expect(forGm(covered)).toMatchObject({ damage_type_id: 'fire' });
    expect(forGroup(covered)).not.toHaveProperty('damage_type_id');
    const hidden = await attackLines(ACTOR, facts, unseen(), party(), nextId);
    expect(forGm(hidden)).toMatchObject({ damage_type_id: 'fire' });
    expect(forGroup(hidden)).not.toHaveProperty('damage_type_id');
    expect(forGroup(hidden)).not.toHaveProperty('label');
  });

  test('is left out when the attack does no damage', async () => {
    const lines = await attackLines(
      ACTOR,
      { ...facts, damageTypeId: null },
      seen(),
      party(),
      nextId,
    );
    expect(lines[0]?.body).not.toHaveProperty('damage_type_id');
  });

  test('goes with the damage of a hit, which has it as well', async () => {
    const hit = {
      ...facts,
      outcome: 'hit',
      damage: { roll: { id: 'd1', spec: '1d6', total: 4, natural: 0 }, damageTypeId: 'fire' },
    } as const;
    const lines = await attackLines(ACTOR, hit, seen(), party(), nextId);
    expect(lines[0]?.body).toMatchObject({
      damage_type_id: 'fire',
      damage: { damage_type_id: 'fire', total: 4 },
    });
  });
});

describe('areaLines', () => {
  const facts = { shape: 'sphere', damageTypeId: 'fire', cells: [10, 11, 70, 71] } as const;
  const sees = (...cells: number[]) => new Set(cells);

  test('is one line for everybody when the group sees the caster and all the cells', async () => {
    const lines = await areaLines(
      ACTOR,
      { ...facts, seen: sees(10, 11, 70, 71, 99) },
      party(),
      nextId,
    );
    expect(lines).toEqual([
      {
        actor: ACTOR,
        kind: 'combat_area',
        visibility: 'all',
        body: {
          who: { token_id: 't-party', name: 'Aldara' },
          damage_type_id: 'fire',
          shape: 'sphere',
          cells: [10, 11, 70, 71],
        },
      },
    ]);
  });

  test('tells the group only the cells it sees, in the order they are in, and the whole to the master, tied by a twin', async () => {
    const lines = await areaLines(ACTOR, { ...facts, seen: sees(71, 10) }, party(), nextId);
    expect(lines.map(({ visibility }) => visibility)).toEqual(['gm', 'all']);
    expect(forGm(lines)).toEqual({
      who: { token_id: 't-party', name: 'Aldara' },
      damage_type_id: 'fire',
      shape: 'sphere',
      cells: [10, 11, 70, 71],
      twin: 'twin-1',
    });
    expect(forGroup(lines)).toEqual({
      who: { token_id: 't-party', name: 'Aldara' },
      damage_type_id: 'fire',
      shape: 'sphere',
      cells: [10, 71],
      twin: 'twin-1',
    });
  });

  test('is only the master’s when the group sees none of the cells, though it sees who casts it', async () => {
    const lines = await areaLines(ACTOR, { ...facts, seen: sees(5, 6) }, party(), nextId);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ visibility: 'gm', kind: 'combat_area' });
    expect(lines[0]?.body).toMatchObject({ cells: [10, 11, 70, 71] });
    expect(lines[0]?.body).not.toHaveProperty('twin');
  });

  test('does not name a caster that the group does not see, and has no type when the effect has none', async () => {
    const lines = await areaLines(
      ACTOR,
      { ...facts, damageTypeId: null, seen: sees(10, 11, 70, 71) },
      unseen(),
      nextId,
    );
    expect(forGm(lines)).toMatchObject({ who: { token_id: 't-unseen', name: 'Sombra' } });
    expect(forGroup(lines)).toMatchObject({ who: null, cells: [10, 11, 70, 71] });
    expect(forGroup(lines)).not.toHaveProperty('damage_type_id');
    expect(forGm(lines)).not.toHaveProperty('damage_type_id');
  });

  test('gives the group the name of a caster that is disguised as the disguise has it', async () => {
    const lines = await areaLines(
      ACTOR,
      { ...facts, seen: sees(10) },
      seen({ cover: { label: 'Aldeano', side: 'neutral', portrait: null } }),
      nextId,
    );
    expect(forGroup(lines)).toMatchObject({ who: { name: 'Aldeano' } });
    expect(forGm(lines)).toMatchObject({ who: { name: 'Orco' } });
  });
});

describe('saveLines', () => {
  const facts = { roll, label: 'Aliento', dc: 14, outcome: 'failure' } as const;

  test('names who saves to the group', async () => {
    const lines = await saveLines(ACTOR, facts, party(), seen(), nextId);
    expect(forGroup(lines)).toMatchObject({ who: { token_id: 't-party', name: 'Aldara' } });
  });

  test('gives the name of the effect only of a source that is seen and is what it looks', async () => {
    const plain = await saveLines(ACTOR, facts, party(), seen(), nextId);
    expect(forGroup(plain)).toMatchObject({ label: 'Aliento' });
    const covered = await saveLines(
      ACTOR,
      facts,
      party(),
      seen({ cover: { label: 'Aldeano', side: 'neutral', portrait: null } }),
      nextId,
    );
    expect(forGroup(covered)).not.toHaveProperty('label');
    expect(forGm(covered)).toMatchObject({ label: 'Aliento' });
  });
});

describe('saveLines for a saver that the group does not see', () => {
  const facts = { roll, label: 'Aliento', dc: 14, outcome: 'failure' } as const;

  test('are told to the group when it sees the source, and to the game master alone when it sees nobody', async () => {
    const told = await saveLines(ACTOR, facts, unseen(), seen(), nextId);
    expect(told.map(({ visibility }) => visibility)).toContain('all');
    const untold = await saveLines(ACTOR, facts, unseen(), unseen({ id: 't-other' }), nextId);
    expect(untold.map(({ visibility }) => visibility)).toStrictEqual(['gm']);
    const trap = await saveLines(ACTOR, facts, unseen(), null, nextId);
    expect(trap.map(({ visibility }) => visibility)).toStrictEqual(['gm']);
  });
});

describe('checkLines', () => {
  const facts = { roll, label: 'Sigilo', secret: false };

  test('tells the group what it was for when it sees a creature that is what it looks', async () => {
    const lines = await checkLines(ACTOR, facts, seen(), nextId);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ visibility: 'all', body: { label: 'Sigilo' } });
  });

  test('leaves a line for the game master alone when it is secret, even for a creature the group sees', async () => {
    const lines = await checkLines(ACTOR, { ...facts, secret: true }, seen(), nextId);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ visibility: 'gm', body: { label: 'Sigilo' } });
  });
});

const person = { kind: 'person', userId: 'u' } as const;

describe('what happens to a creature on nobody’s account', () => {
  test('is written for the game master alone when the group does not see the creature', async () => {
    const hidden = boardToken({ id: 'x', side: 'foe', hidden: true });
    expect(await effectLines(person, { what: 'dead' }, hidden, null, nextId)).toStrictEqual([
      {
        actor: person,
        kind: 'combat_effect',
        visibility: 'gm',
        body: { what: 'dead', who: { token_id: 'x', name: hidden.label } },
      },
    ]);
  });

  test('is written for everybody, and names nobody that did it, when the group sees the creature', async () => {
    const friend = boardToken({ id: 'y', side: 'party' });
    const [line, ...rest] = await effectLines(
      person,
      { what: 'heal', amount: 3 },
      friend,
      null,
      nextId,
    );
    expect(rest).toHaveLength(0);
    expect(line).toMatchObject({ visibility: 'all', body: { what: 'heal', amount: 3 } });
    expect(line?.body).not.toHaveProperty('by');
  });
});
