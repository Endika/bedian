import type { OwnAsset } from '../assets/AssetGateway';
import type { ExportedMap } from '../board/MapRepository';
import type { ExportedCampaign } from '../campaign/CampaignAccess';
import type { ExportedSeat } from '../campaign/CampaignSeats';
import type { ExportedCharacter } from '../character/CharacterRepository';
import type { RollMessage, RollSecret } from '../dice/RollMessage';
import type { OwnData } from './AccountGateway';

export function serializeOwnData(
  data: OwnData,
  characters: readonly ExportedCharacter[],
  campaigns: readonly ExportedCampaign[],
  seats: readonly ExportedSeat[],
  maps: readonly ExportedMap[],
  rolls: readonly RollMessage[],
  rollSecrets: readonly RollSecret[],
  assets: readonly OwnAsset[],
): string {
  return JSON.stringify(
    { ...data, characters, campaigns, seats, maps, rolls, rollSecrets, assets },
    null,
    2,
  );
}
