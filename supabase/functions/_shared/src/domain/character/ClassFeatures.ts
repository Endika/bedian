// Generated from src/domain/character/ClassFeatures.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** What a class or a species lets a character do in its turn besides what everybody may. */
export const CLASS_FEATURES = [
  'second-wind',
  'action-surge',
  'rage',
  'bonus-dash',
  'bonus-disengage',
  'patient-defense',
  'step-of-the-wind',
  'bardic-inspiration',
  'channel-divinity',
  'wild-shape',
  'innate-sorcery',
  'reckless-attack',
  'lay-on-hands',
  'cure-poison',
  'bonus-strike',
  'flurry-of-blows',
  'flurry-strike',
  'breath-cone',
  'breath-line',
  'draconic-flight',
  'stonecunning',
  'large-form',
  'clouds-jaunt',
  'fires-burn',
  'frosts-chill',
  'hills-tumble',
  'adrenaline-rush',
] as const;

export type ClassFeatureId = (typeof CLASS_FEATURES)[number];

/** What is spent to use some features, a number of times between rests; two features may spend of the same. */
export type FeatureCounter = {
  id: string;
  max: number;
  /** How many uses a short rest gives back; a long one gives them all. */
  onShortRest: number;
};

/** What a breath throws at every creature in its area, itself apart: they save with Dexterity for half. */
export type Breath = {
  shape: 'cone' | 'line';
  feet: number;
  dc: number;
  dice: string;
  damageTypeId: string;
};

/** What is added to a blow that has landed, on the creature it landed on. */
export type AddedBlow = {
  damage: { dice: string; damageTypeId: string } | null;
  conditionId: string | null;
};

export type ClassFeature = {
  id: ClassFeatureId;
  /** What it takes from the turn; `none` for the one that takes nothing. */
  economy: 'action' | 'bonus' | 'none';
  /** Null for a feature that is used as often as the turn allows. */
  counter: FeatureCounter | null;
  /** How many of its counter each use spends, when it is not one. */
  cost?: number;
  /** What it rolls to heal, if it heals. */
  healing?: string;
  /** The attack it makes, and how many times it may in the turn it is used. */
  strike?: { weaponId: string; times: number };
  breath?: Breath;
  blow?: AddedBlow;
  /** The temporary hit points it gives. */
  temporaryHitPoints?: number;
};

/** What keeps an orc at 1 hit point when it would drop to 0, by itself and once between long rests. */
export const RELENTLESS_ENDURANCE = 'relentless-endurance';

/** What a character has spent of each counter since it last rested; one it has not used is left out. */
export type SpentFeatures = Readonly<Record<string, number>>;

/** A feature as whoever plays the character is told it; `uses` is null for one that is not counted. */
export type FeatureLeft = {
  id: ClassFeatureId;
  economy: ClassFeature['economy'];
  uses: { left: number; max: number } | null;
};
