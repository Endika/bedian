import { isUuid } from '../../domain/shared/uuid';
import { withBase } from '../navigation/paths';

export function newCharacterFor(campaignId: string): string {
  return withBase(`/personajes/nuevo?campana=${campaignId}`);
}

export function campaignToReturnTo(query: Readonly<Record<string, string>>): string | null {
  return isUuid(query.campana) ? query.campana : null;
}

export function backToCampaign(campaignId: string, characterId: string): string {
  return withBase(`/campanas/${campaignId}?personaje=${characterId}`);
}

export function suggestedCharacter(query: Readonly<Record<string, string>>): string | null {
  return isUuid(query.personaje) ? query.personaje : null;
}
