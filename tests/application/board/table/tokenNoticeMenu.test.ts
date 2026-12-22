import { describe, expect, test } from 'vitest';
import {
  entriesOf,
  hiddenCommand,
  rootEntries,
  showCommand,
} from '../../../../src/application/board/table/tokenMenu';
import {
  NOTICE_STEP,
  noticeChoices,
  noticeEntries,
} from '../../../../src/application/board/table/tokenNoticeMenu';
import { boardToken } from '../../../server/board/boardFixtures';

const wolf = (overrides = {}) =>
  boardToken({ id: 'w', side: 'foe', ownerId: null, label: 'Lobo', hidden: true, ...overrides });
const ids = (entries: { id: string }[]) => entries.map((entry) => entry.id);

describe('the entry of the difficulty to notice', () => {
  test('is in the menu of a token that hides, and goes to its own step', () => {
    expect(noticeEntries(wolf())).toStrictEqual([
      {
        id: 'notice',
        label: 'Que la noten (nadie la nota)',
        command: { kind: 'step', step: NOTICE_STEP },
      },
    ]);
    expect(NOTICE_STEP).toBe('notice');
    expect(ids(rootEntries(wolf(), []))).toContain('notice');
    expect(
      ids(rootEntries(wolf({ cover: { label: 'Mercader', side: 'neutral', portrait: null } }), [])),
    ).toContain('notice');
  });

  test('says the difficulty it has', () => {
    expect(noticeEntries(wolf({ noticeDc: 15 }))[0]?.label).toBe('Que la noten (CD 15)');
  });

  test('is not there for a token that is shown, for one of the party, or for one with copies or a copy', () => {
    expect(noticeEntries(wolf({ hidden: false }))).toStrictEqual([]);
    expect(noticeEntries(boardToken({ hidden: true }))).toStrictEqual([]);
    expect(ids(rootEntries(wolf({ hidden: false }), []))).not.toContain('notice');
    const twin = wolf({ id: 'c', copyOf: 'w' });
    expect(ids(rootEntries(wolf(), [wolf(), twin]))).not.toContain('notice');
    expect(ids(rootEntries(twin, [wolf(), twin]))).not.toContain('notice');
  });

  test('comes after the entry that hides, in the menu of the game master only', () => {
    const entries = ids(rootEntries(wolf(), []));
    expect(entries.indexOf('notice')).toBe(entries.indexOf('hidden') + 1);
    expect(ids(entriesOf('root', wolf(), [], [], false, 'u1'))).not.toContain('notice');
  });
});

describe('the choices of that step', () => {
  const choose = (token = wolf()) => noticeChoices(token);

  test('are the usual difficulties, in order, and none', () => {
    expect(ids(choose())).toStrictEqual([
      'notice-8',
      'notice-10',
      'notice-12',
      'notice-15',
      'notice-18',
      'notice-20',
      'notice-25',
    ]);
    expect(choose()[3]).toMatchObject({
      label: 'CD 15',
      command: {
        kind: 'noticeDc',
        dc: 15,
        done: 'La ficha «Lobo» se esconde y el grupo podrá notarla.',
      },
    });
  });

  test('offer the Stealth of a creature of the bestiary and not that of a generic token', () => {
    expect(ids(choose(wolf({ monsterId: 'wolf' })))[0]).toBe('notice-stealth');
    expect(choose(wolf({ monsterId: 'wolf' }))[0]).toMatchObject({
      label: 'Según su Sigilo',
      command: { kind: 'noticeDc', dc: 'stealth' },
    });
    expect(ids(choose())).not.toContain('notice-stealth');
  });

  test('leave out the difficulty it has, and offer taking it away only when it has one', () => {
    expect(ids(choose(wolf({ noticeDc: 12 })))).not.toContain('notice-12');
    expect(ids(choose(wolf({ noticeDc: 12 }))).at(-1)).toBe('notice-none');
    expect(choose(wolf({ noticeDc: 12 })).at(-1)).toMatchObject({
      label: 'Que nadie la note',
      command: {
        kind: 'noticeDc',
        dc: null,
        done: 'La ficha «Lobo» se esconde sin que nadie pueda notarla.',
      },
    });
    expect(ids(choose())).not.toContain('notice-none');
    expect(ids(choose(wolf({ noticeDc: 7 })))).toHaveLength(8);
  });

  test('are the entries of the step for the game master, and none for a player', () => {
    expect(ids(entriesOf(NOTICE_STEP, wolf(), [], [], true, 'gm'))).toStrictEqual(ids(choose()));
    expect(entriesOf(NOTICE_STEP, wolf(), [], [], false, 'u1')).toStrictEqual([]);
  });
});

describe('hiding and showing a token', () => {
  test('showing is the same whether the token hides or not', () => {
    const shown = {
      kind: 'patch',
      patch: { hidden: false },
      done: 'La ficha «Lobo» se muestra a los jugadores.',
    };
    expect(showCommand(wolf())).toStrictEqual(shown);
    expect(showCommand(wolf({ hidden: false }))).toStrictEqual(shown);
  });

  test('toggles what it is and says so', () => {
    expect(hiddenCommand(wolf())).toStrictEqual({
      kind: 'patch',
      patch: { hidden: false },
      done: 'La ficha «Lobo» se muestra a los jugadores.',
    });
    expect(hiddenCommand(wolf({ hidden: false }))).toStrictEqual({
      kind: 'patch',
      patch: { hidden: true },
      done: 'La ficha «Lobo» queda oculta a los jugadores.',
    });
  });
});
