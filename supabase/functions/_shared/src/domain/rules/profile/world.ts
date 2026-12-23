// Generated from src/domain/rules/profile/world.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export interface TravelPaceEffect {
  readonly mode: 'advantage' | 'disadvantage';
  readonly skillIds: readonly string[];
}

export interface TravelPace {
  readonly id: string;
  readonly name: string;
  readonly metresPerMinute: number;
  readonly kilometresPerHour: number;
  readonly kilometresPerDay: number;
  readonly effects: readonly TravelPaceEffect[];
}

export interface TravelTerrain {
  readonly id: string;
  readonly name: string;
  /** The fastest pace the terrain allows; null where the vehicle sets it. */
  readonly maxPaceId: string | null;
  /** The distance of an encounter in metres: `count` dice of `sides` sides times `metresPerDie`. */
  readonly encounterDistance: {
    readonly count: number;
    readonly sides: number;
    readonly metresPerDie: number;
  };
  readonly foragingDc: number;
  readonly navigationDc: number;
  readonly searchDc: number;
  readonly note: string | null;
}

export interface Travel {
  readonly paces: readonly TravelPace[];
  readonly terrains: readonly TravelTerrain[];
}

/** The XP an encounter may be worth for each character of the party. */
export interface EncounterXpBudget {
  readonly low: number;
  readonly moderate: number;
  readonly high: number;
}

export interface TrapSeverity {
  readonly severity: 'moderate' | 'deadly';
  readonly minLevel: number;
  readonly maxLevel: number;
}

export interface TrapLevelTable {
  readonly columns: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

export interface Trap {
  readonly id: string;
  readonly name: string;
  readonly severities: readonly TrapSeverity[];
  readonly trigger: string;
  readonly duration: string;
  readonly description: string;
  readonly countermeasures: string;
  /** How to adapt the trap to higher levels; null where the trap has no rule for it. */
  readonly scaling: string | null;
  readonly levelTable: TrapLevelTable | null;
}
