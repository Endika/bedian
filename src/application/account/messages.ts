import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../auth/messages';

export function accountErrorMessage(error: string): string {
  return error === 'network' ? NETWORK_MESSAGE : UNKNOWN_MESSAGE;
}
