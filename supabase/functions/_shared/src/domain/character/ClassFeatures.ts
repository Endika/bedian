// Generated from src/domain/character/ClassFeatures.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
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

/** They work with no combat on too. */
export const HEALING_FEATURES = [
  'second-wind',
  'lay-on-hands',
  'cure-poison',
] as const satisfies readonly ClassFeatureId[];
export type HealingFeatureId = (typeof HEALING_FEATURES)[number];

/** Spent to use features, a number of times between rests; two features may share one. */
export type FeatureCounter = {
  id: string;
  max: number;
  /** How many uses a short rest gives back; a long one gives all. */
  onShortRest: number;
};

/** Every creature in the area but the breather saves with Dexterity for half. */
export type Breath = {
  shape: 'cone' | 'line';
  feet: number;
  dc: number;
  dice: string;
  damageTypeId: string;
};

export type AddedBlow = {
  damage: { dice: string; damageTypeId: string } | null;
  conditionId: string | null;
};

export type ClassFeature = {
  id: ClassFeatureId;
  /** What it takes from the turn. */
  economy: 'action' | 'bonus' | 'none';
  /** Null when used as often as the turn allows. */
  counter: FeatureCounter | null;
  /** Defaults to one. */
  cost?: number;
  healing?: string;
  strike?: { weaponId: string; times: number };
  breath?: Breath;
  blow?: AddedBlow;
  temporaryHitPoints?: number;
};

/** By itself, once between long rests: an orc dropping to 0 stays at 1. */
export const RELENTLESS_ENDURANCE = 'relentless-endurance';

/** Since the last rest; unused counters are left out. */
export type SpentFeatures = Readonly<Record<string, number>>;

export type FeatureLeft = {
  id: ClassFeatureId;
  economy: ClassFeature['economy'];
  uses: { left: number; max: number } | null;
};

/** `cost` uses at a time. */
export type HealingLeft = { id: HealingFeatureId; left: number; max: number; cost: number };
