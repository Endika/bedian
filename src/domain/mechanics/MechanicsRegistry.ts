import type { RuleProfile } from '../rules/RuleProfile';
import type { AdvancementPolicy } from './AdvancementPolicy';
import type { CombatPolicy } from './CombatPolicy';
import type { DerivationPolicy } from './DerivationPolicy';
import type { HomebrewPolicy } from './HomebrewPolicy';
import { MechanicsError } from './MechanicsError';
import type { MovementPolicy } from './MovementPolicy';
import { SRD_MECHANICS_ID } from './mechanicsIds';
import type { NeedsPolicy } from './NeedsPolicy';
import type { PerceptionPolicy } from './PerceptionPolicy';
import type { RestPolicy } from './RestPolicy';
import type { SheetLayout } from './SheetLayout';
import { srdAdvancement } from './srd/srdAdvancement';
import { srdCombat } from './srd/srdCombat';
import { srdDerivation } from './srd/srdDerivation';
import { srdHomebrew } from './srd/srdHomebrew';
import { srdMovement } from './srd/srdMovement';
import { srdNeeds } from './srd/srdNeeds';
import { srdPerception } from './srd/srdPerception';
import { srdRest } from './srd/srdRest';
import { srdSheetLayout } from './srd/srdSheetLayout';
import { srdVision } from './srd/srdVision';
import type { VisionPolicy } from './VisionPolicy';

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
