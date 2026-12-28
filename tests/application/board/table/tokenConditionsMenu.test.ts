import { describe, expect, test } from 'vitest';
import {
  CONDITIONS_STEP,
  conditionsCommand,
  conditionsEntry,
  conditionsFormOf,
} from '../../../../src/application/board/table/tokenConditionsMenu';
import { entriesOf, rootEntries } from '../../../../src/application/board/table/tokenMenu';
import { boardToken } from '../../../server/board/boardFixtures';

const orc = (over: Parameters<typeof boardToken>[0] = {}) =>
  boardToken({ label: 'Orco', side: 'foe', ownerId: null, ...over });
const ids = (entries: { id: string }[]) => entries.map((entry) => entry.id);

describe('the entry of the conditions', () => {
  test('goes to its own step, with its own words', () => {
    expect(conditionsEntry).toStrictEqual({
      id: 'conditions',
      label: 'Condiciones',
      command: { kind: 'step', step: 'conditions' },
    });
    expect(CONDITIONS_STEP).toBe('conditions');
  });

  test('is in the menu of the game master of a token, a disguised one and a token of the party included', () => {
    expect(ids(rootEntries(orc(), []))).toContain('conditions');
    expect(ids(rootEntries(orc({ side: 'party', ownerId: 'u1' }), []))).toContain('conditions');
    expect(
      ids(rootEntries(orc({ cover: { label: 'Mercader', side: 'neutral', portrait: null } }), [])),
    ).toContain('conditions');
  });

  test('comes after the bars and before the border', () => {
    const entries = ids(rootEntries(orc(), []));
    expect(entries.indexOf('conditions')).toBe(entries.indexOf('bars') + 1);
    expect(entries.indexOf('border')).toBe(entries.indexOf('conditions') + 1);
  });

  test('is not in the menu of scenery, of a token with copies or of a copy', () => {
    expect(ids(rootEntries(orc({ side: 'ambient' }), []))).not.toContain('conditions');
    const original = orc({ id: 'o' });
    const twin = orc({ id: 'c', copyOf: 'o' });
    expect(ids(rootEntries(original, [original, twin]))).not.toContain('conditions');
    expect(ids(rootEntries(twin, [original, twin]))).not.toContain('conditions');
  });

  test('is not in the menu of the player who carries the token: only the game master sets conditions', () => {
    const mine = orc({ side: 'party', ownerId: 'u1' });
    expect(ids(entriesOf('root', mine, [], [mine], false, 'u1'))).not.toContain('conditions');
  });

  test('has no entries at its step, which is a form', () => {
    expect(entriesOf('conditions', orc(), [], [], true, 'gm')).toStrictEqual([]);
    expect(entriesOf('conditions', orc(), [], [], false, 'u1')).toStrictEqual([]);
  });
});

describe('the form of the conditions', () => {
  test('is none at any other step', () => {
    expect(conditionsFormOf(orc(), 'root')).toBeNull();
    expect(conditionsFormOf(orc(), { hp: 'set' })).toBeNull();
  });

  test('lists the conditions in the order of the rules, the surrender, the rage, the innate sorcery and the concentration, with the ones the token has ticked', () => {
    const form = conditionsFormOf(
      orc({ id: 't9', conditions: ['prone', 'grappled'] }),
      'conditions',
    );
    expect(form?.key).toBe('conditions-t9');
    expect(form?.title).toBe('Condiciones de Orco');
    expect(form?.options.map(({ name }) => name)).toStrictEqual([
      'Agarrado',
      'Apresado',
      'Asustado',
      'Aturdido',
      'Cegado',
      'Derribado',
      'Ensordecido',
      'Envenenado',
      'Hechizado',
      'Incapacitado',
      'Inconsciente',
      'Invisible',
      'Paralizado',
      'Petrificado',
      'Rendido',
      'En furia',
      'Hechicería innata',
      'Concentración',
    ]);
    expect(form?.options.filter(({ checked }) => checked).map(({ id }) => id)).toStrictEqual([
      'grappled',
      'prone',
    ]);
  });

  test('offers the seven levels of exhaustion, none to six, and starts at the one the token has', () => {
    const form = conditionsFormOf(orc({ exhaustion: 4 }), 'conditions');
    expect(form?.exhaustion).toBe(4);
    expect(form?.levels).toStrictEqual([
      { value: 0, name: 'Sin cansancio' },
      { value: 1, name: 'Cansancio 1' },
      { value: 2, name: 'Cansancio 2' },
      { value: 3, name: 'Cansancio 3' },
      { value: 4, name: 'Cansancio 4' },
      { value: 5, name: 'Cansancio 5' },
      { value: 6, name: 'Cansancio 6' },
    ]);
  });
});

describe('what the form comes to', () => {
  test('is the patch of the whole list in the order of the rules, and the level, said in words', () => {
    expect(conditionsCommand(orc(), { ids: ['prone', 'blinded'], exhaustion: 2 })).toStrictEqual({
      kind: 'patch',
      patch: { conditions: ['blinded', 'prone'], exhaustion: 2 },
      done: 'La ficha «Orco» tiene ahora: Cegado, Derribado, Cansancio 2.',
    });
  });

  test('says when the token is left with none', () => {
    expect(
      conditionsCommand(orc({ conditions: ['prone'], exhaustion: 1 }), { ids: [], exhaustion: 0 }),
    ).toStrictEqual({
      kind: 'patch',
      patch: { conditions: [], exhaustion: 0 },
      done: 'La ficha «Orco» se queda sin condiciones.',
    });
  });

  test('is nothing when the token has just that, whatever the order of the ticks', () => {
    expect(
      conditionsCommand(orc({ conditions: ['blinded', 'prone'], exhaustion: 2 }), {
        ids: ['prone', 'blinded'],
        exhaustion: 2,
      }),
    ).toBeNull();
    expect(conditionsCommand(orc(), { ids: [], exhaustion: 0 })).toBeNull();
  });

  test('is a change when only the level, only one more condition or only another condition differs', () => {
    const held = orc({ conditions: ['blinded'], exhaustion: 2 });
    expect(conditionsCommand(held, { ids: ['blinded'], exhaustion: 3 })).not.toBeNull();
    expect(conditionsCommand(held, { ids: ['blinded', 'prone'], exhaustion: 2 })).not.toBeNull();
    expect(conditionsCommand(held, { ids: ['prone'], exhaustion: 2 })).not.toBeNull();
    expect(conditionsCommand(held, { ids: [], exhaustion: 2 })).not.toBeNull();
  });
});
