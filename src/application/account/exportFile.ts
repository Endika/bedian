import type { ExportedCopilot } from '../ai/CopilotGateway';
import type { OwnAsset } from '../assets/AssetGateway';
import type { ExportedMap } from '../board/MapRepository';
import type { ExportedCampaign } from '../campaign/CampaignAccess';
import type { ExportedSeat } from '../campaign/CampaignSeats';
import type { ExportedDossier } from '../campaign/dossier/DossierRepository';
import type { ExportedCharacter } from '../character/CharacterRepository';
import type { RollMessage, RollSecret } from '../dice/RollMessage';
import type { OwnData } from './AccountGateway';

export function serializeOwnData(
  data: OwnData,
  characters: readonly ExportedCharacter[],
  campaigns: readonly ExportedCampaign[],
  seats: readonly ExportedSeat[],
  dossiers: readonly ExportedDossier[],
  maps: readonly ExportedMap[],
  rolls: readonly RollMessage[],
  rollSecrets: readonly RollSecret[],
  assets: readonly OwnAsset[],
  copilot: ExportedCopilot,
  gameEvents: readonly object[],
  gameSessions: readonly object[],
  characterWear: readonly object[],
): string {
  return JSON.stringify(
    {
      ...data,
      characters,
      campaigns,
      seats,
      dossiers,
      maps,
      rolls,
      rollSecrets,
      assets,
      copilot,
      gameEvents,
      gameSessions,
      characterWear,
    },
    null,
    2,
  );
}
