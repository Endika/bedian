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
  /** Null where the vehicle sets it. */
  readonly maxPaceId: string | null;
  /** In metres: `count`d`sides` times `metresPerDie`. */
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

/** Per character of the party. */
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
  /** For higher levels; null when it has no rule. */
  readonly scaling: string | null;
  readonly levelTable: TrapLevelTable | null;
}
