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

export function creatureIconId(creatureType: string | null | undefined): CreatureIconId {
  const type = creatureType?.trim().toLowerCase();
  return CREATURE_ICON_IDS.find((id) => id === type) ?? 'generic';
}
