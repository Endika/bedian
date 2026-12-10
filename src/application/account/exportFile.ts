import type { ExportedCharacter } from '../character/CharacterRepository';
import type { OwnData } from './AccountGateway';

export function serializeOwnData(data: OwnData, characters: readonly ExportedCharacter[]): string {
  return JSON.stringify({ ...data, characters }, null, 2);
}
