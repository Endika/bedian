import { describe, expect, test } from 'vitest';
import {
  asksCover,
  copiesEntries,
  coverCommand,
  entriesOf,
  isLinked,
  leaveNotice,
  ownerEntries,
  renameCommand,
  rootEntries,
  seatPeople,
  sheetEntry,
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
    expect(ids(entries)).toStrictEqual([
      'sheet',
      'hp-set',
      'bars',
      'conditions',
      'border',
      'hidden',
      'side',
      'rename',
      'cover',
      'copies',
      'remove',
    ]);
    expect(labels(entries)).toStrictEqual([
      'Ver ficha',
      'Dar PG',
      'Barras',
      'Condiciones',
      'Color del borde',
      'Ocultar a los jugadores',
      'Cambiar bando',
      'Renombrar',
      'Disfrazar',
      'Hacer copias',
      'Quitar',
    ]);
  });

  test('hides what is shown and shows what is hidden, saying so', () => {
    expect(rootEntries(foe(), [])[5]?.command).toStrictEqual({
      kind: 'patch',
      patch: { hidden: true },
      done: 'La ficha «Orco» queda oculta a los jugadores.',
    });
    const shown = rootEntries(foe({ hidden: true }), [])[5];
    expect(shown?.label).toBe('Mostrar a los jugadores');
    expect(shown?.command).toStrictEqual({
      kind: 'patch',
      patch: { hidden: false },
      done: 'La ficha «Orco» se muestra a los jugadores.',
    });
  });

  test('of a token of the party cannot hide it and can say who carries it', () => {
    const entries = rootEntries(ally(), []);
    expect(ids(entries)).toStrictEqual([
      'sheet',
      'hp-set',
      'bars',
      'conditions',
      'border',
      'side',
      'rename',
      'owner',
      'copies',
      'remove',
    ]);
    expect(entries[7]?.label).toBe('Asignar quién la lleva');
  });

  test('of a character that has hit points changes them but never takes them away', () => {
    expect(ids(rootEntries(ally({ characterId: 'c1', hpCurrent: 5, hpMax: 9 }), []))).toStrictEqual(
      [
        'sheet',
        'hp-damage',
        'hp-heal',
        'hp-set',
        'bars',
        'conditions',
        'border',
        'side',
        'rename',
        'owner',
        'copies',
        'remove',
      ],
    );
  });

  test('goes to a step with all but the first and the last, and takes the token away with the last', () => {
    const entries = rootEntries(ally(), []);
    expect(entries.map((entry) => entry.command)).toStrictEqual([
      { kind: 'sheet' },
      { kind: 'step', step: { hp: 'set' } },
      { kind: 'step', step: 'bars' },
      { kind: 'step', step: 'conditions' },
      { kind: 'step', step: 'border' },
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
    expect(ids(entries)).toStrictEqual(['sheet', 'copies', 'remove-copies', 'remove']);
    expect(entries[2]?.command).toStrictEqual({
      kind: 'removeCopies',
      done: 'Las copias de «Orco» se desvanecen.',
    });
  });

  test('of a copy is not copied again, and it offers the same to the game master as the original', () => {
    expect(ids(rootEntries(twin, [original, twin]))).toStrictEqual([
      'sheet',
      'remove-copies',
      'remove',
    ]);
  });

  test('of scenery has no copies', () => {
    expect(ids(rootEntries(foe({ side: 'ambient' }), []))).toStrictEqual([
      'sheet',
      'border',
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
    expect(entriesOf('copies', foe(), [], [], true, 'u1')).toStrictEqual(entries);
  });

  test('says each entry as the game master reads it, and where it leads', () => {
    expect(rootEntries(original, [original, twin])).toStrictEqual([
      sheetEntry,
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
  const typed = (label: string, portrait: string | null = null) => ({ label, portrait });
  const covered = foe({ cover: { label: 'La posadera', side: 'neutral', portrait: null } });

  test("is offered to a foe or a neutral that is nobody's character, and to nobody else", () => {
    expect(ids(rootEntries(foe(), []))).toContain('cover');
    expect(ids(rootEntries(foe({ side: 'neutral' }), []))).toContain('cover');
    expect(ids(rootEntries(ally(), []))).not.toContain('cover');
    expect(ids(rootEntries(foe({ side: 'ambient' }), []))).not.toContain('cover');
    expect(ids(rootEntries(foe({ characterId: 'c1' }), []))).not.toContain('cover');
  });

  test('of a disguised token is changed or taken off, not renamed or given another side', () => {
    const entries = rootEntries(covered, []);
    expect(ids(entries)).toStrictEqual([
      'sheet',
      'hp-set',
      'bars',
      'conditions',
      'border',
      'hidden',
      'cover',
      'reveal',
      'remove',
    ]);
    expect(entries[7]).toMatchObject({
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
    expect(rootEntries(covered, [])[6]).toStrictEqual({
      id: 'cover',
      label: 'Cambiar disfraz',
      command: { kind: 'step', step: 'cover' },
    });
  });

  test('the sides of a disguise are chosen by their own ids', () => {
    expect(ids(entriesOf('cover', foe(), [], [], true, 'u1'))).toStrictEqual([
      'cover-foe',
      'cover-neutral',
    ]);
  });

  test('first asks which side the group will take the token for, then for a name', () => {
    expect(labels(entriesOf('cover', foe(), [], [], true, 'u1'))).toStrictEqual([
      'Que parezca hostil',
      'Que parezca neutral',
    ]);
    expect(entriesOf('cover', foe(), [], [], true, 'u1')[1]?.command).toStrictEqual({
      kind: 'step',
      step: { cover: 'neutral' },
    });
    expect(entriesOf({ cover: 'neutral' }, foe(), [], [], true, 'u1')).toStrictEqual([]);
    expect(asksCover({ cover: 'foe' })).toBe(true);
    expect(asksCover('rename')).toBe(false);
    expect(asksCover('root')).toBe(false);
    expect(asksCover({ leave: 'foe' })).toBe(false);
  });

  test('is the name typed, trimmed and cut to the length of a name, with the side chosen', () => {
    expect(
      coverCommand(foe(), 'neutral', typed('  La posadera ', 'gente-tabernera')),
    ).toStrictEqual({
      kind: 'disguise',
      label: 'La posadera',
      side: 'neutral',
      portrait: 'gente-tabernera',
      done: 'La ficha «Orco» se muestra al grupo como «La posadera», neutral: solo tú sabes quién es.',
    });
    expect(coverCommand(foe(), 'foe', typed('a'.repeat(60)))).toMatchObject({
      label: 'a'.repeat(40),
    });
  });

  test('is nothing when the name is empty or it is what the token already is', () => {
    expect(coverCommand(foe(), 'neutral', typed('   ', 'gente-nina'))).toBeNull();
    expect(coverCommand(foe(), 'foe', typed('Orco'))).toBeNull();
    expect(coverCommand(foe(), 'foe', typed('Orco', 'gente-nina'))).not.toBeNull();
    expect(coverCommand(foe(), 'neutral', typed('Orco'))).not.toBeNull();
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
    expect(entriesOf({ leave: 'foe' }, carried(), [], [], true, 'u1')).toStrictEqual([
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
    expect(ids(entriesOf('root', foe(), people(), [], true, 'u1'))).toStrictEqual(
      ids(rootEntries(foe(), [])),
    );
    expect(ids(entriesOf('side', foe(), people(), [], true, 'u1'))).toStrictEqual(
      ids(sideEntries(foe())),
    );
    expect(ids(entriesOf('owner', ally(), people(), [], true, 'u1'))).toStrictEqual(['owner-u1']);
  });

  test('are none for renaming, which asks for a name', () => {
    expect(entriesOf('rename', foe(), people(), [], true, 'u1')).toStrictEqual([]);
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

describe('the hit points in the menu', () => {
  const hurt = (over = {}) => foe({ hpCurrent: 5, hpMax: 20, ...over });

  test('a token that has some can be damaged, healed, set or have them taken away', () => {
    const entries = rootEntries(hurt(), []);
    expect(ids(entries).slice(0, 5)).toStrictEqual([
      'sheet',
      'hp-damage',
      'hp-heal',
      'hp-set',
      'hp-clear',
    ]);
    expect(labels(entries).slice(1, 5)).toStrictEqual([
      'Daño',
      'Curación',
      'Fijar PG',
      'Quitar PG',
    ]);
    expect(entries[1]?.command).toStrictEqual({ kind: 'step', step: { hp: 'damage' } });
    expect(entries[2]?.command).toStrictEqual({ kind: 'step', step: { hp: 'heal' } });
    expect(entries[3]?.command).toStrictEqual({ kind: 'step', step: { hp: 'set' } });
    expect(entries[4]?.command).toStrictEqual({
      kind: 'patch',
      patch: { hp: null },
      done: '«Orco» deja de llevar la cuenta de sus PG.',
    });
  });

  test('a token that has none can be given some', () => {
    expect(labels(rootEntries(foe(), [])).slice(0, 2)).toStrictEqual(['Ver ficha', 'Dar PG']);
  });

  test('a character keeps the hit points of its sheet: they are changed but never taken away', () => {
    const character = hurt({ side: 'party', characterId: 'c1' });
    expect(ids(rootEntries(character, [])).slice(0, 4)).toStrictEqual([
      'sheet',
      'hp-damage',
      'hp-heal',
      'hp-set',
    ]);
    expect(ids(rootEntries(character, []))).not.toContain('hp-clear');
  });

  test('a character whose sheet cannot be read has none to change or give', () => {
    const character = foe({ side: 'party', characterId: 'c1' });
    expect(ids(rootEntries(character, [])).filter((id) => id.startsWith('hp-'))).toStrictEqual([]);
  });

  test('scenery has none, and a token with copies is not changed', () => {
    expect(ids(rootEntries(hurt({ side: 'ambient' }), [])).some((id) => id.startsWith('hp-'))).toBe(
      false,
    );
    const twin = hurt({ id: 'c', copyOf: 'o' });
    expect(ids(rootEntries(twin, [twin])).some((id) => id.startsWith('hp-'))).toBe(false);
  });

  test('a disguised token has them too', () => {
    const covered = hurt({ cover: { label: 'Mercader', side: 'neutral', portrait: null } });
    expect(ids(rootEntries(covered, [])).slice(0, 4)).toStrictEqual([
      'sheet',
      'hp-damage',
      'hp-heal',
      'hp-set',
    ]);
  });

  test('the steps of the hit points have no entries: they ask what to write', () => {
    for (const hp of ['damage', 'heal', 'set'] as const) {
      expect(entriesOf({ hp }, hurt(), [], [], true, 'u1')).toStrictEqual([]);
    }
  });
});

describe('the menu of a player', () => {
  test('holds the sheet and nothing else, at its first step', () => {
    expect(entriesOf('root', foe(), [], [], false, 'u1')).toStrictEqual([sheetEntry]);
    expect(entriesOf('side', foe(), [], [], false, 'u1')).toStrictEqual([]);
    expect(entriesOf({ hp: 'set' }, foe(), [], [], false, 'u1')).toStrictEqual([]);
  });

  test('says the entry as «Ver ficha», which opens the sheet', () => {
    expect(sheetEntry).toStrictEqual({
      id: 'sheet',
      label: 'Ver ficha',
      command: { kind: 'sheet' },
    });
  });
});

describe('the menu of a creature in turn', () => {
  const turn = ['attack-with', 'save-with', 'end-turn'];
  const withTurn = (token: ReturnType<typeof foe>, tokens: ReturnType<typeof foe>[] = []) =>
    rootEntries(token, tokens, true);

  test('offers attacking, a saving throw and ending the turn after the sheet, and only then', () => {
    const entries = withTurn(foe());
    expect(ids(entries).slice(0, 4)).toStrictEqual(['sheet', ...turn]);
    expect(ids(entries).slice(4)).toStrictEqual(ids(rootEntries(foe(), [])).slice(1));
    expect(labels(entries).slice(1, 4)).toStrictEqual([
      'Atacar con…',
      'Salvación…',
      'Terminar turno',
    ]);
    expect(ids(rootEntries(foe(), []))).not.toContain('end-turn');
    expect(ids(rootEntries(foe(), [], false))).not.toContain('attack-with');
  });

  test('goes to the steps of attacking and of the saving throw, and ends the turn', () => {
    const [, attack, save, end] = withTurn(foe());
    expect(attack?.command).toStrictEqual({ kind: 'step', step: 'attack-with' });
    expect(save?.command).toStrictEqual({ kind: 'step', step: 'save-with' });
    expect(end?.command).toStrictEqual({ kind: 'endTurn' });
  });

  test('is the same for a disguised creature and for one with copies', () => {
    const covered = foe({ cover: { label: 'La posadera', side: 'neutral', portrait: null } });
    expect(ids(withTurn(covered)).slice(0, 4)).toStrictEqual(['sheet', ...turn]);
    const original = foe({ id: 'o' });
    const twin = foe({ id: 'c', copyOf: 'o' });
    expect(ids(withTurn(original, [original, twin]))).toStrictEqual([
      'sheet',
      ...turn,
      'copies',
      'remove-copies',
      'remove',
    ]);
  });

  test('is asked for through the entries of the root step, for the game master only', () => {
    expect(ids(entriesOf('root', foe(), [], [], true, 'u1', true))).toContain('end-turn');
    expect(ids(entriesOf('root', foe(), [], [], true, 'u1'))).not.toContain('end-turn');
    expect(ids(entriesOf('root', foe(), [], [], false, 'u1', true))).toStrictEqual(['sheet']);
  });

  test('has no entries at the steps of attacking and of the saving throw: they ask for more', () => {
    expect(entriesOf('attack-with', foe(), [], [], true, 'u1', true)).toStrictEqual([]);
    expect(entriesOf('save-with', foe(), [], [], true, 'u1', true)).toStrictEqual([]);
  });
});
