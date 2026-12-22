// Generated from src/domain/mechanics/MechanicsRegistry.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { RuleProfile } from '../rules/RuleProfile.ts';
import type { AdvancementPolicy } from './AdvancementPolicy.ts';
import type { CombatPolicy } from './CombatPolicy.ts';
import type { DerivationPolicy } from './DerivationPolicy.ts';
import type { HomebrewPolicy } from './HomebrewPolicy.ts';
import { MechanicsError } from './MechanicsError.ts';
import type { MovementPolicy } from './MovementPolicy.ts';
import { SRD_MECHANICS_ID } from './mechanicsIds.ts';
import type { NeedsPolicy } from './NeedsPolicy.ts';
import type { PerceptionPolicy } from './PerceptionPolicy.ts';
import type { RestPolicy } from './RestPolicy.ts';
import type { SheetLayout } from './SheetLayout.ts';
import { srdAdvancement } from './srd/srdAdvancement.ts';
import { srdCombat } from './srd/srdCombat.ts';
import { srdDerivation } from './srd/srdDerivation.ts';
import { srdHomebrew } from './srd/srdHomebrew.ts';
import { srdMovement } from './srd/srdMovement.ts';
import { srdNeeds } from './srd/srdNeeds.ts';
import { srdPerception } from './srd/srdPerception.ts';
import { srdRest } from './srd/srdRest.ts';
import { srdSheetLayout } from './srd/srdSheetLayout.ts';
import { srdVision } from './srd/srdVision.ts';
import type { VisionPolicy } from './VisionPolicy.ts';

/** The mechanics a profile plays by; a house profile reuses the policies that do not change and swaps those that do. */
export interface MechanicsPolicies {
  readonly derivation: DerivationPolicy;
  readonly advancement: AdvancementPolicy;
  readonly sheet: SheetLayout;
  readonly movement: MovementPolicy;
  readonly vision: VisionPolicy;
  readonly combat: CombatPolicy;
  readonly perception: PerceptionPolicy;
  readonly rest: RestPolicy;
  readonly needs: NeedsPolicy;
  readonly homebrew: HomebrewPolicy;
}

export class MechanicsRegistry {
  private readonly policies: ReadonlyMap<string, MechanicsPolicies>;

  constructor(policies: ReadonlyMap<string, MechanicsPolicies>) {
    this.policies = policies;
  }

  forProfile(profile: Pick<RuleProfile, 'mechanicsId'>): MechanicsPolicies {
    const found = this.policies.get(profile.mechanicsId);
    if (found === undefined) {
      throw new MechanicsError(`The profile uses unknown mechanics "${profile.mechanicsId}"`);
    }
    return found;
  }
}

export const srdMechanics: MechanicsPolicies = {
  derivation: srdDerivation,
  advancement: srdAdvancement,
  sheet: srdSheetLayout,
  movement: srdMovement,
  vision: srdVision,
  combat: srdCombat,
  perception: srdPerception,
  rest: srdRest,
  needs: srdNeeds,
  homebrew: srdHomebrew,
};

export const standardMechanics = new MechanicsRegistry(new Map([[SRD_MECHANICS_ID, srdMechanics]]));
