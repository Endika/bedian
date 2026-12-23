import type { MoveReason } from '../../../domain/board/MoveError';

export type BoardError =
  | 'invalid_request'
  | 'board_not_found'
  | 'campaign_not_found'
  | 'map_not_found'
  | 'too_many_boards'
  | 'map_too_crowded'
  | 'board_full'
  | 'no_party'
  | 'nobody_to_gather'
  | 'no_room'
  | 'token_not_found'
  | 'not_your_token'
  | 'player_not_found'
  | 'owner_not_player'
  | 'no_room_for_copies'
  | 'token_linked'
  | 'character_not_cast'
  | 'character_on_board'
  | 'stale_version'
  | 'move_blocked'
  | 'not_your_turn'
  | 'turn_moved'
  | 'cannot_act'
  | 'nothing_left'
  | 'conflict'
  | 'rate_limited'
  | 'must_stand'
  | 'out_of_bounds'
  | 'cell_occupied'
  | 'cell_blocked'
  | 'too_far_from_door'
  | 'not_a_door'
  | 'door_locked'
  | 'forbidden'
  | 'not_a_secret_door'
  | 'in_combat'
  | 'zone_not_found'
  | 'not_found'
  | 'network'
  | 'unknown';

/** A refused move says which rule it broke and at which step of the path, so the screen can mark it. */
export type BoardFailure =
  | { ok: false; error: BoardError }
  | { ok: false; error: 'move_refused'; reason: MoveReason; step: number };

export type BoardResult<T> = { ok: true; value: T } | BoardFailure;
