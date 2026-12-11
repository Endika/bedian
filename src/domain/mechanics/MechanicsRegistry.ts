import type { RuleProfile } from '../rules/RuleProfile';
import type { AdvancementPolicy } from './AdvancementPolicy';
import type { DerivationPolicy } from './DerivationPolicy';
import { MechanicsError } from './MechanicsError';
import type { MovementPolicy } from './MovementPolicy';
import { SRD_MECHANICS_ID } from './mechanicsIds';
import type { SheetLayout } from './SheetLayout';
import { srdAdvancement } from './srd/srdAdvancement';
import { srdDerivation } from './srd/srdDerivation';
import { srdMovement } from './srd/srdMovement';
import { srdSheetLayout } from './srd/srdSheetLayout';

/** The mechanics a profile plays by; a house profile reuses the policies that do not change and swaps those that do. */
export interface MechanicsPolicies {
  readonly derivation: DerivationPolicy;
  readonly advancement: AdvancementPolicy;
  readonly sheet: SheetLayout;
  readonly movement: MovementPolicy;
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
};

export const standardMechanics = new MechanicsRegistry(new Map([[SRD_MECHANICS_ID, srdMechanics]]));
