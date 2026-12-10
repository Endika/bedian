import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../auth/messages';
import type { AccountError } from './AccountGateway';

export function accountErrorMessage(error: AccountError): string {
  return error === 'network' ? NETWORK_MESSAGE : UNKNOWN_MESSAGE;
}
