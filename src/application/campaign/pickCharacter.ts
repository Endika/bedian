import { withBase } from '../navigation/paths';

const CAMPAIGN_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Creating a character from a seat leaves the table in the address, so the wizard can come back to it. */
export function newCharacterFor(campaignId: string): string {
  return withBase(`/personajes/nuevo?campana=${campaignId}`);
}

/** The table to return to once the character is made, if the address names one. */
export function campaignToReturnTo(query: Readonly<Record<string, string>>): string | null {
  const id = query.campana;
  return id !== undefined && CAMPAIGN_ID.test(id) ? id : null;
}

/** The table, with the new character waiting to be picked. */
export function backToCampaign(campaignId: string, characterId: string): string {
  return withBase(`/campanas/${campaignId}?personaje=${characterId}`);
}

/** The character the address suggests, when the person is about to pick one. */
export function suggestedCharacter(query: Readonly<Record<string, string>>): string | null {
  return query.personaje ?? null;
}
