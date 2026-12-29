import type { AccountError } from '../../application/account/AccountGateway';
import type { AuthError } from '../../application/auth/AuthGateway';
import type { MapStoreError } from '../../application/board/MapRepository';
import type { CampaignStoreError } from '../../application/campaign/CampaignAccess';
import type { SeatError } from '../../application/campaign/CampaignSeats';
import type { DossierError } from '../../application/campaign/dossier/DossierRepository';
import type { CharacterStoreError } from '../../application/character/CharacterRepository';
import type { FeedbackError } from '../../application/feedback/FeedbackGateway';

type ErrorFields = { name?: unknown; code?: unknown; message?: unknown };

function field(error: unknown, key: keyof ErrorFields): unknown {
  return typeof error === 'object' && error !== null ? (error as ErrorFields)[key] : undefined;
}

function isNetworkError(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  const message = field(error, 'message');
  return (
    field(error, 'name') === 'AuthRetryableFetchError' ||
    (typeof message === 'string' && message.startsWith('TypeError:'))
  );
}

export function mapAuthError(error: unknown): AuthError {
  if (isNetworkError(error)) return 'network';
  const code = field(error, 'code');
  if (code === 'invalid_credentials') return 'invalid_credentials';
  if (code === 'email_not_confirmed') return 'email_not_confirmed';
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') {
    return 'too_many_requests';
  }
  if (code === 'captcha_failed') return 'captcha_failed';
  if (code === 'same_password') return 'same_password';
  if (code === 'weak_password') return 'weak_password';
  if (code === 'session_not_found' || field(error, 'name') === 'AuthSessionMissingError') {
    return 'session_expired';
  }
  return 'unknown';
}

export function mapNetworkError(error: unknown): AccountError {
  return isNetworkError(error) ? 'network' : 'unknown';
}

export function isExistingAccountError(error: unknown): boolean {
  const code = field(error, 'code');
  return code === 'user_already_exists' || code === 'email_exists';
}

export type Failure<E> = { ok: false; error: E };

export function failure<E>(error: unknown, map: (error: unknown) => E): Failure<E> {
  return { ok: false, error: map(error) };
}

export async function attempt<T, E>(
  run: () => Promise<T>,
  map: (error: unknown) => E,
): Promise<T | Failure<E>> {
  try {
    return await run();
  } catch (error) {
    return failure(error, map);
  }
}

type StoreError = CharacterStoreError & MapStoreError;

function mapStoreError(error: unknown): StoreError {
  if (isNetworkError(error)) return 'network';
  const code = field(error, 'code');
  if (code === '23505') return 'conflict';
  if (code === '54000') return 'too_many';
  if (code === '23514') return 'invalid';
  return 'unknown';
}

export function mapFeedbackError(error: unknown): FeedbackError {
  if (isNetworkError(error)) return 'network';
  return field(error, 'code') === '54000' ? 'too_many' : 'unknown';
}

/** `P0002`: a board that is missing or that the person does not run, one answer for both. */
export function mapBoardDeleteError(error: unknown): 'board_not_found' | 'network' | 'unknown' {
  if (isNetworkError(error)) return 'network';
  return field(error, 'code') === 'P0002' ? 'board_not_found' : 'unknown';
}

export function mapCampaignError(error: unknown): CampaignStoreError {
  if (isNetworkError(error)) return 'network';
  const code = field(error, 'code');
  if (code === '54000') return 'too_many';
  if (code === '23514' || (typeof code === 'string' && code.startsWith('22'))) return 'invalid';
  return 'unknown';
}

const OWN_CAMPAIGN_CODE = 'BD001';

export function mapSeatError(error: unknown): SeatError {
  if (isNetworkError(error)) return 'network';
  const code = field(error, 'code');
  if (code === '42501') return 'forbidden';
  if (code === '54000') return 'too_many';
  if (code === '23514' || code === '22023') return 'invalid';
  return 'unknown';
}

export function mapDossierError(error: unknown): DossierError {
  if (isNetworkError(error)) return 'network';
  const code = field(error, 'code');
  if (code === '42501') return 'forbidden';
  if (code === '40001') return 'conflict';
  if (code === '23514' || code === '22023') return 'invalid';
  return 'unknown';
}

/** One answer for every refusal, so a token cannot be probed; only the gm of that table is told it is their own. */
export function mapInviteError(error: unknown): SeatError {
  if (field(error, 'code') === OWN_CAMPAIGN_CODE) return 'own_campaign';
  const mapped = mapSeatError(error);
  return mapped === 'invalid' ? 'invalid_invitation' : mapped;
}

export const mapCharacterError: (error: unknown) => CharacterStoreError = mapStoreError;

/** A portrait refusal means a character they do not see: same answer as a missing one. */
export const mapPortraitError = (error: unknown): CharacterStoreError =>
  field(error, 'code') === '42501' ? 'not_found' : mapCharacterError(error);

export const mapMapError: (error: unknown) => MapStoreError = mapStoreError;
