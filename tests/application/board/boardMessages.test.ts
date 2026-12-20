import { describe, expect, test } from 'vitest';
import type { BoardError } from '../../../src/application/board/BoardGateway';
import { boardFailureMessage } from '../../../src/application/board/boardMessages';
import { moveError } from '../../../src/domain/board/MoveError';

const ERRORS: BoardError[] = [
  'invalid_request',
  'board_not_found',
  'campaign_not_found',
  'map_not_found',
  'too_many_boards',
  'map_too_crowded',
  'board_full',
  'no_party',
  'nobody_to_gather',
  'no_room',
  'token_not_found',
  'not_your_token',
  'player_not_found',
  'owner_not_player',
  'no_room_for_copies',
  'token_linked',
  'stale_version',
  'move_blocked',
  'not_your_turn',
  'turn_moved',
  'must_stand',
  'out_of_bounds',
  'cell_occupied',
  'cell_blocked',
  'too_far_from_door',
  'not_a_door',
  'door_locked',
  'forbidden',
  'not_a_secret_door',
  'in_combat',
  'network',
  'unknown',
];

describe('boardFailureMessage', () => {
  test('tells a table that moved under the player to reload', () => {
    expect(boardFailureMessage({ ok: false, error: 'stale_version' })).toBe(
      'Alguien ha movido la mesa: recargando el tablero.',
    );
  });

  test('has its own text for every error, none of them a code', () => {
    const texts = ERRORS.map((error) => boardFailureMessage({ ok: false, error }));
    expect(new Set(texts).size).toBe(ERRORS.length);
    for (const text of texts) expect(text).toMatch(/^[A-ZÁÉÍÓÚ¡¿].*[.:!?]$/);
  });

  test('a refused move says what the rules say about its reason', () => {
    expect(
      boardFailureMessage({ ok: false, error: 'move_refused', reason: 'corner_cut', step: 3 }),
    ).toBe(moveError('corner_cut', 3).message);
    expect(
      boardFailureMessage({ ok: false, error: 'move_refused', reason: 'too_far', step: 0 }),
    ).toBe(moveError('too_far', 0).message);
  });

  test('says the same of the network as the rest of the app', () => {
    expect(boardFailureMessage({ ok: false, error: 'network' })).toContain('conexión');
  });
});
