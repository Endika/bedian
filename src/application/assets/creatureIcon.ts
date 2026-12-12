export const CREATURE_ICON_IDS = [
  'aberration',
  'beast',
  'celestial',
  'construct',
  'dragon',
  'elemental',
  'fey',
  'fiend',
  'giant',
  'humanoid',
  'monstrosity',
  'ooze',
  'plant',
  'undead',
  'generic',
] as const;

export type CreatureIconId = (typeof CREATURE_ICON_IDS)[number];

/** The icon for a creature type of the SRD; anything else, or no type at all, gets the generic one. */
export function creatureIconId(creatureType: string | null | undefined): CreatureIconId {
  const type = creatureType?.trim().toLowerCase();
  return CREATURE_ICON_IDS.find((id) => id === type) ?? 'generic';
}
