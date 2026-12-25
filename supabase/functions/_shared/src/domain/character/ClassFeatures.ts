// Generated from src/domain/character/ClassFeatures.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** The features of a class that are used at the table a number of times between rests. */
export const COUNTED_FEATURES = ['second-wind', 'action-surge'] as const;

export type CountedFeatureId = (typeof COUNTED_FEATURES)[number];

/** How many times a character may use a feature between rests, and what it rolls to heal if it heals. */
export type FeatureUses = { id: CountedFeatureId; max: number; healing?: string };

/** What a character has spent of each feature since it last rested; one it has not used is left out. */
export type SpentFeatures = Readonly<Partial<Record<CountedFeatureId, number>>>;

/** How many uses of a feature are left. */
export type FeatureLeft = { id: CountedFeatureId; left: number; max: number };
