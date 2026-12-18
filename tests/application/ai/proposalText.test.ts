import { describe, expect, test } from 'vitest';
import { describeCall, describeReport, speakerOf } from '../../../src/application/ai/proposalText';

const names = { t1: 'Mara' };

describe('describeCall', () => {
  test('says who moves and where', () => {
    expect(
      describeCall({ id: 'c', name: 'move_token', args: { tokenId: 't1', x: 3, y: 4 } }, names),
    ).toBe('Mover a Mara a la casilla (3, 4)');
    expect(
      describeCall({ id: 'c', name: 'move_token', args: { tokenId: 'zz', x: 0, y: 0 } }, names),
    ).toBe('Mover a una ficha a la casilla (0, 0)');
  });

  test('says when a token is put on a cell with no regard for walls or distance', () => {
    expect(
      describeCall(
        { id: 'c', name: 'move_token', args: { tokenId: 't1', x: 3, y: 4, free: true } },
        names,
      ),
    ).toBe('Recolocar a Mara en la casilla (3, 4), sin tener en cuenta muros ni distancia');
    expect(
      describeCall(
        { id: 'c', name: 'move_token', args: { tokenId: 't1', x: 3, y: 4, free: false } },
        names,
      ),
    ).toBe('Mover a Mara a la casilla (3, 4)');
  });

  test('says who stands beside whom, with a placeholder for a token it does not know', () => {
    const beside = (tokenId: string, near: string) =>
      describeCall(
        { id: 'c', name: 'move_token', args: { tokenId, near } },
        { ...names, t2: 'Sarcófago' },
      );
    expect(beside('t1', 't2')).toBe('Mover a Mara junto a Sarcófago');
    expect(beside('zz', 'yy')).toBe('Mover a una ficha junto a una ficha');
  });

  test('says the party goes to another place', () => {
    expect(describeCall({ id: 'c', name: 'go_to_place', args: { placeId: 'p' } }, names)).toBe(
      'Llevar al grupo a otro lugar de la campaña',
    );
  });

  test('says what is rolled, why, and whether it is in secret', () => {
    expect(
      describeCall(
        { id: 'c', name: 'request_roll', args: { dice: '1d20+5', reason: 'Oír' } },
        names,
      ),
    ).toBe('Tirar 1d20+5 para «Oír»');
    expect(
      describeCall(
        { id: 'c', name: 'request_roll', args: { dice: '1d6', reason: '', visibility: 'gm' } },
        names,
      ),
    ).toBe('Tirar 1d6, en secreto');
    expect(describeCall({ id: 'c', name: 'request_roll', args: { dice: '1d6' } }, names)).toBe(
      'Tirar 1d6',
    );
  });

  test('says that any other action cannot be done yet', () => {
    expect(describeCall({ id: 'c', name: 'heal', args: {} }, names)).toBe(
      'Una acción que todavía no se puede hacer en la mesa',
    );
  });
});

describe('speakerOf', () => {
  test('is the narration for a narration and the name of whoever speaks', () => {
    expect(speakerOf({ kind: 'narration', text: 'x' }, names)).toBe('Narración');
    expect(speakerOf({ kind: 'speech', speakerId: 't1', text: 'x' }, names)).toBe('Mara');
    expect(speakerOf({ kind: 'speech', speakerId: 'zz', text: 'x' }, names)).toBe('alguien');
  });
});

describe('describeReport', () => {
  test('says what was done', () => {
    expect(describeReport({ id: 'c', name: 'move_token', ok: true, data: {} })).toBe(
      'Ficha movida.',
    );
    expect(describeReport({ id: 'c', name: 'request_roll', ok: true, data: {} })).toBe(
      'Tirada hecha.',
    );
    expect(describeReport({ id: 'c', name: 'go_to_place', ok: true, data: {} })).toBe(
      'El grupo ha llegado al nuevo lugar.',
    );
    expect(describeReport({ id: 'c', name: null, ok: true, data: {} })).toBe('Acción hecha.');
  });

  test('says why it could not, with a reason when the code is known', () => {
    expect(
      describeReport({ id: 'c', name: 'move_token', ok: false, code: 'no_route', data: {} }),
    ).toBe('No se pudo mover la ficha: no hay camino hasta esa casilla.');
    const refused = (code: string) =>
      describeReport({ id: 'c', name: 'go_to_place', ok: false, code, data: {} });
    expect(refused('place_has_no_map')).toBe(
      'No se pudo llevar al grupo: ese lugar no tiene mapa.',
    );
    expect(refused('place_not_found')).toBe(
      'No se pudo llevar al grupo: ese lugar ya no está en la campaña.',
    );
    expect(refused('already_here')).toBe(
      'No se pudo llevar al grupo: el grupo ya está en ese lugar.',
    );
    const stuck = (code: string) =>
      describeReport({ id: 'c', name: 'move_token', ok: false, code, data: {} });
    expect(stuck('near_itself')).toBe(
      'No se pudo mover la ficha: una ficha no puede ponerse junto a sí misma.',
    );
    expect(stuck('near_not_found')).toBe(
      'No se pudo mover la ficha: la ficha de destino ya no está.',
    );
    expect(stuck('no_route_near')).toBe(
      'No se pudo mover la ficha: no hay camino hasta un sitio libre junto a esa ficha.',
    );
    expect(
      describeReport({ id: 'c', name: 'request_roll', ok: false, code: 'rate_limited', data: {} }),
    ).toBe('No se pudo hacer la tirada: se han hecho demasiadas tiradas seguidas.');
    expect(describeReport({ id: 'c', name: null, ok: false, code: 'invalid_call', data: {} })).toBe(
      'No se pudo hacer una acción: algo ha fallado.',
    );
  });
});
