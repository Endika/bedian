import type { ExportedCampaign } from '../campaign/CampaignAccess';
import type { ExportedCharacter } from '../character/CharacterRepository';
import type { OwnData } from './AccountGateway';

export function serializeOwnData(
  data: OwnData,
  characters: readonly ExportedCharacter[],
  campaigns: readonly ExportedCampaign[],
): string {
  return JSON.stringify({ ...data, characters, campaigns }, null, 2);
}
