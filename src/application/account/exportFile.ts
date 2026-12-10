import type { OwnData } from './AccountGateway';

export function serializeOwnData(data: OwnData): string {
  return JSON.stringify(data, null, 2);
}
