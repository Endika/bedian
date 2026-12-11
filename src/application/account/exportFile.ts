import type { ExportedCampaign } from '../campaign/CampaignAccess';
import type { ExportedCharacter } from '../character/CharacterRepository';
import type { RollMessage, RollSecret } from '../dice/RollMessage';
import type { OwnData } from './AccountGateway';

export function serializeOwnData(
  data: OwnData,
  characters: readonly ExportedCharacter[],
  campaigns: readonly ExportedCampaign[],
  rolls: readonly RollMessage[],
  rollSecrets: readonly RollSecret[],
): string {
  return JSON.stringify({ ...data, characters, campaigns, rolls, rollSecrets }, null, 2);
}
