import { describe, expect, test } from 'vitest';
import type { BoardToken } from '../../../src/domain/board/BoardToken';
import {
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
      seen({ cover: { label: 'Aldeano', side: 'neutral' } }),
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
      seen({ cover: { label: 'Aldeano', side: 'neutral' } }),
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
