import type { ExportedMap } from '../board/MapRepository';
import type { ExportedCampaign } from '../campaign/CampaignAccess';
import type { ExportedCharacter } from '../character/CharacterRepository';
import type { RollMessage } from '../dice/RollMessage';
import type { OwnData } from './AccountGateway';

export function serializeOwnData(
  data: OwnData,
  characters: readonly ExportedCharacter[],
  campaigns: readonly ExportedCampaign[],
  maps: readonly ExportedMap[],
  rolls: readonly RollMessage[],
): string {
  return JSON.stringify({ ...data, characters, campaigns, maps, rolls }, null, 2);
}
