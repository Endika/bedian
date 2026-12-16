import { describe, expect, test } from 'vitest';
import {
  asksName,
  copiesEntries,
  coverCommand,
  entriesOf,
  isLinked,
  leaveNotice,
  ownerEntries,
  renameCommand,
  rootEntries,
  seatPeople,
  sideEntries,
} from '../../../../src/application/board/table/tokenMenu';
import type { Seat } from '../../../../src/application/campaign/CampaignSeats';
import { MAX_COPIES } from '../../../../src/domain/board/BoardToken';
import { boardToken } from '../../../server/board/boardFixtures';

const foe = (over = {}) => boardToken({ side: 'foe', ownerId: null, label: 'Orco', ...over });
const ally = (over = {}) => boardToken({ side: 'party', ownerId: null, label: 'Aldara', ...over });
const ids = (entries: { id: string }[]) => entries.map((entry) => entry.id);
const labels = (entries: { label: string }[]) => entries.map((entry) => entry.label);

describe('the menu of a token', () => {
  test('of a foe hides it, changes its side, renames it and removes it', () => {
    const entries = rootEntries(foe(), []);
    expect(ids(entries)).toStrictEqual(['hidden', 'side', 'rename', 'cover', 'copies', 'remove']);
    expect(labels(entries)).toStrictEqual([
      'Ocultar a los jugadores',
      'Cambiar bando',
      'Renombrar',
      'Disfrazar',
      'Hacer copias',
      'Quitar',
    ]);
  });

  test('hides what is shown and shows what is hidden, saying so', () => {
    expect(rootEntries(foe(), [])[0]?.command).toStrictEqual({
      kind: 'patch',
      patch: { hidden: true },
      done: 'La ficha «Orco» queda oculta a los jugadores.',
    });
    const shown = rootEntries(foe({ hidden: true }), [])[0];
    expect(shown?.label).toBe('Mostrar a los jugadores');
    expect(shown?.command).toStrictEqual({
      kind: 'patch',
      patch: { hidden: false },
      done: 'La ficha «Orco» se muestra a los jugadores.',
    });
  });

  test('of a token of the party cannot hide it and can say who carries it', () => {
    const entries = rootEntries(ally(), []);
    expect(ids(entries)).toStrictEqual(['side', 'rename', 'owner', 'copies', 'remove']);
    expect(entries[2]?.label).toBe('Asignar quién la lleva');
  });

  test('goes to a step with the first four and takes the token away with the last', () => {
    const entries = rootEntries(ally(), []);
    expect(entries.map((entry) => entry.command)).toStrictEqual([
      { kind: 'step', step: 'side' },
      { kind: 'step', step: 'rename' },
      { kind: 'step', step: 'owner' },
      { kind: 'step', step: 'copies' },
      { kind: 'remove', done: 'La ficha «Aldara» sale del tablero.' },
    ]);
  });
});

describe('the menu of a token that has copies, or is one', () => {
  const original = foe({ id: 'o' });
  const twin = foe({ id: 'c', copyOf: 'o' });

  test('of the original copies again, takes the copies away and removes it: nothing that would tell them apart', () => {
    const entries = rootEntries(original, [original, twin]);
    expect(ids(entries)).toStrictEqual(['copies', 'remove-copies', 'remove']);
    expect(entries[1]?.command).toStrictEqual({
      kind: 'removeCopies',
      done: 'Las copias de «Orco» se desvanecen.',
    });
  });

  test('of a copy is not copied again, and it offers the same to the game master as the original', () => {
    expect(ids(rootEntries(twin, [original, twin]))).toStrictEqual(['remove-copies', 'remove']);
  });

  test('of scenery has no copies', () => {
    expect(ids(rootEntries(foe({ side: 'ambient' }), []))).toStrictEqual([
      'hidden',
      'side',
      'rename',
      'remove',
    ]);
  });

  test('the copies offered go from one to four, saying how many and that only the game master knows', () => {
    const entries = copiesEntries(foe());
    expect(labels(entries)).toStrictEqual(['1 copia', '2 copias', '3 copias', '4 copias']);
    expect(entries[0]?.command).toStrictEqual({
      kind: 'copy',
      count: 1,
      done: '«Orco» tiene 1 copia a su lado: solo tú sabes cuál es la real.',
    });
    expect(entriesOf('copies', foe(), [], [])).toStrictEqual(entries);
  });

  test('says each entry as the game master reads it, and where it leads', () => {
    expect(rootEntries(original, [original, twin])).toStrictEqual([
      { id: 'copies', label: 'Hacer más copias', command: { kind: 'step', step: 'copies' } },
      {
        id: 'remove-copies',
        label: 'Quitar copias',
        command: { kind: 'removeCopies', done: 'Las copias de «Orco» se desvanecen.' },
      },
      {
        id: 'remove',
        label: 'Quitar',
        command: { kind: 'remove', done: 'La ficha «Orco» sale del tablero.' },
      },
    ]);
    expect(rootEntries(foe(), [])).toContainEqual({
      id: 'copies',
      label: 'Hacer copias',
      command: { kind: 'step', step: 'copies' },
    });
  });

  test('the copies are asked for by their own ids', () => {
    expect(ids(copiesEntries(foe()))).toStrictEqual([
      'copies-1',
      'copies-2',
      'copies-3',
      'copies-4',
    ]);
    expect(
      Math.max(
        ...copiesEntries(foe()).map(({ command }) => (command.kind === 'copy' ? command.count : 0)),
      ),
    ).toBeLessThanOrEqual(MAX_COPIES);
  });

  test('a token with no copies among the tokens of the board is an ordinary one', () => {
    expect(isLinked(original, [original])).toBe(false);
    expect(isLinked(original, [original, twin])).toBe(true);
    expect(isLinked(twin, [])).toBe(true);
  });
});

describe('the disguise of a token', () => {
  const covered = foe({ cover: { label: 'La posadera', side: 'neutral' } });

  test("is offered to a foe or a neutral that is nobody's character, and to nobody else", () => {
    expect(ids(rootEntries(foe(), []))).toContain('cover');
    expect(ids(rootEntries(foe({ side: 'neutral' }), []))).toContain('cover');
    expect(ids(rootEntries(ally(), []))).not.toContain('cover');
    expect(ids(rootEntries(foe({ side: 'ambient' }), []))).not.toContain('cover');
    expect(ids(rootEntries(foe({ characterId: 'c1' }), []))).not.toContain('cover');
  });

  test('of a disguised token is changed or taken off, not renamed or given another side', () => {
    const entries = rootEntries(covered, []);
    expect(ids(entries)).toStrictEqual(['hidden', 'cover', 'reveal', 'remove']);
    expect(entries[2]).toMatchObject({
      label: 'Revelar',
      command: { kind: 'reveal', done: 'La ficha «Orco» deja ver quién es.' },
    });
  });

  test('offers to disguise what is not disguised, and to change the disguise of what is', () => {
    expect(rootEntries(foe(), [])).toContainEqual({
      id: 'cover',
      label: 'Disfrazar',
      command: { kind: 'step', step: 'cover' },
    });
    expect(rootEntries(covered, [])[1]).toStrictEqual({
      id: 'cover',
      label: 'Cambiar disfraz',
      command: { kind: 'step', step: 'cover' },
    });
  });

  test('the sides of a disguise are chosen by their own ids', () => {
    expect(ids(entriesOf('cover', foe(), [], []))).toStrictEqual(['cover-foe', 'cover-neutral']);
  });

  test('first asks which side the group will take the token for, then for a name', () => {
    expect(labels(entriesOf('cover', foe(), [], []))).toStrictEqual([
      'Que parezca hostil',
      'Que parezca neutral',
    ]);
    expect(entriesOf('cover', foe(), [], [])[1]?.command).toStrictEqual({
      kind: 'step',
      step: { cover: 'neutral' },
    });
    expect(entriesOf({ cover: 'neutral' }, foe(), [], [])).toStrictEqual([]);
    expect(asksName({ cover: 'foe' })).toBe(true);
    expect(asksName('rename')).toBe(true);
    expect(asksName('root')).toBe(false);
    expect(asksName({ leave: 'foe' })).toBe(false);
  });

  test('is the name typed, trimmed and cut to the length of a name, with the side chosen', () => {
    expect(coverCommand(foe(), 'neutral', '  La posadera ')).toStrictEqual({
      kind: 'disguise',
      label: 'La posadera',
      side: 'neutral',
      done: 'La ficha «Orco» se muestra al grupo como «La posadera», neutral: solo tú sabes quién es.',
    });
    expect(coverCommand(foe(), 'foe', 'a'.repeat(60))).toMatchObject({ label: 'a'.repeat(40) });
  });

  test('is nothing when the name is empty or it is what the token already is', () => {
    expect(coverCommand(foe(), 'neutral', '   ')).toBeNull();
    expect(coverCommand(foe(), 'foe', 'Orco')).toBeNull();
    expect(coverCommand(foe(), 'neutral', 'Orco')).not.toBeNull();
  });
});

describe('the sides to change to', () => {
  test('are all but the one it has', () => {
    expect(labels(sideEntries(foe()))).toStrictEqual(['Del grupo', 'Neutral', 'Escenario']);
    expect(ids(sideEntries(ally()))).toStrictEqual(['side-foe', 'side-neutral', 'side-ambient']);
  });

  test('say the new side', () => {
    expect(sideEntries(foe())[1]?.command).toStrictEqual({
      kind: 'patch',
      patch: { side: 'neutral' },
      done: 'La ficha «Orco» cambia de bando: ahora es neutral.',
    });
  });

  test('show a hidden token that joins the party, as the party is never hidden', () => {
    const [toParty] = sideEntries(foe({ hidden: true }));
    expect(toParty?.command).toMatchObject({ patch: { side: 'party', hidden: false } });
  });

  test('keep a token that is not hidden as it is when it joins', () => {
    const [toParty] = sideEntries(foe());
    expect(toParty?.command).toMatchObject({ patch: { side: 'party' } });
    expect(toParty?.command).toStrictEqual({
      kind: 'patch',
      patch: { side: 'party' },
      done: 'La ficha «Orco» cambia de bando: ahora es del grupo.',
    });
  });

  test('leave hidden alone for a hidden token that goes to another side', () => {
    const toNeutral = sideEntries(foe({ hidden: true }))[1];
    expect(toNeutral?.command).toMatchObject({ patch: { side: 'neutral' } });
    expect(toNeutral?.command).not.toMatchObject({ patch: { hidden: false } });
  });
});

describe('a token of the party that somebody carries', () => {
  const carried = () => ally({ ownerId: 'u1' });

  test('asks before it goes to another side, for every side', () => {
    expect(sideEntries(carried()).map((entry) => entry.command)).toStrictEqual([
      { kind: 'step', step: { leave: 'foe' } },
      { kind: 'step', step: { leave: 'neutral' } },
      { kind: 'step', step: { leave: 'ambient' } },
    ]);
  });

  test('is not asked for when nobody carries it', () => {
    expect(sideEntries(ally()).every((entry) => entry.command.kind === 'patch')).toBe(true);
  });

  test('is not asked for a token that is not of the party, though somebody carried it', () => {
    expect(
      sideEntries(foe({ ownerId: 'u1' })).every((entry) => entry.command.kind === 'patch'),
    ).toBe(true);
  });

  test('says what it costs, with its name', () => {
    expect(leaveNotice(boardToken({ label: 'Bran' }))).toBe(
      'Bran deja de ser del grupo y su plaza se queda sin ficha.',
    );
  });

  test('is changed on confirming, or left as it is on cancelling', () => {
    expect(entriesOf({ leave: 'foe' }, carried(), [], [])).toStrictEqual([
      {
        id: 'leave-confirm',
        label: 'Cambiar',
        command: {
          kind: 'patch',
          patch: { side: 'foe' },
          done: 'La ficha «Aldara» cambia de bando: ahora es hostil.',
        },
      },
      { id: 'leave-cancel', label: 'Cancelar', command: { kind: 'step', step: 'root' } },
    ]);
  });
});

describe('who may carry a token', () => {
  const people = () => [
    { userId: 'u1', label: 'Ana' },
    { userId: 'u2', label: 'Ben' },
  ];

  test('is nobody, when someone does now, and each person but them', () => {
    const entries = ownerEntries(ally({ ownerId: 'u1' }), people());
    expect(ids(entries)).toStrictEqual(['owner-none', 'owner-u2']);
    expect(labels(entries)).toStrictEqual(['Que no la lleve nadie', 'Ben']);
  });

  test('is only people, when nobody does now', () => {
    expect(ids(ownerEntries(ally(), people()))).toStrictEqual(['owner-u1', 'owner-u2']);
  });

  test('says what changed', () => {
    const entries = ownerEntries(ally({ ownerId: 'u1' }), people());
    expect(entries[0]?.command).toStrictEqual({
      kind: 'patch',
      patch: { ownerId: null },
      done: 'La ficha «Aldara» se queda sin quien la lleve.',
    });
    expect(entries[1]?.command).toStrictEqual({
      kind: 'patch',
      patch: { ownerId: 'u2' },
      done: 'La ficha «Aldara» la lleva ahora Ben.',
    });
  });
});

describe('the people of the table', () => {
  const seat = (over: Partial<Seat>): Seat => ({
    id: 's',
    controller: 'player',
    position: 3,
    userId: 'u1',
    displayName: 'Ana',
    characters: [],
    isMe: false,
    ...over,
  });

  test('are those who sit, named or else by their seat', () => {
    expect(
      seatPeople([seat({}), seat({ userId: 'u2', displayName: null }), seat({ userId: null })]),
    ).toStrictEqual([
      { userId: 'u1', label: 'Ana' },
      { userId: 'u2', label: 'Plaza 3' },
    ]);
  });
});

describe('the entries of each step', () => {
  const people = () => [{ userId: 'u1', label: 'Ana' }];

  test('are those of the step', () => {
    expect(ids(entriesOf('root', foe(), people(), []))).toStrictEqual(ids(rootEntries(foe(), [])));
    expect(ids(entriesOf('side', foe(), people(), []))).toStrictEqual(ids(sideEntries(foe())));
    expect(ids(entriesOf('owner', ally(), people(), []))).toStrictEqual(['owner-u1']);
  });

  test('are none for renaming, which asks for a name', () => {
    expect(entriesOf('rename', foe(), people(), [])).toStrictEqual([]);
  });
});

describe('renaming', () => {
  test('changes the name to what was typed, trimmed', () => {
    expect(renameCommand(foe(), '  Gran Orco ')).toStrictEqual({
      kind: 'patch',
      patch: { label: 'Gran Orco' },
      done: 'La ficha «Orco» ahora se llama «Gran Orco».',
    });
  });

  test('changes nothing for an empty name or the same one', () => {
    expect(renameCommand(foe(), '   ')).toBeNull();
    expect(renameCommand(foe(), '')).toBeNull();
    expect(renameCommand(foe(), ' Orco ')).toBeNull();
  });

  test('cuts the name to what a token holds', () => {
    expect(renameCommand(foe(), 'a'.repeat(41))?.patch.label).toBe('a'.repeat(40));
    expect(renameCommand(foe(), 'a'.repeat(40))?.patch.label).toBe('a'.repeat(40));
  });
});
