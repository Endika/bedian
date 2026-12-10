import type { RuleProfile } from '../rules/RuleProfile';
import type { AdvancementPolicy } from './AdvancementPolicy';
import type { DerivationPolicy } from './DerivationPolicy';
import { MechanicsError } from './MechanicsError';
import { SRD_MECHANICS_ID } from './mechanicsIds';
import { srdAdvancement } from './srd/srdAdvancement';
import { srdDerivation } from './srd/srdDerivation';

/** The mechanics a profile plays by; a house profile reuses the policies that do not change and swaps those that do. */
export interface MechanicsPolicies {
  readonly derivation: DerivationPolicy;
  readonly advancement: AdvancementPolicy;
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
};

export const standardMechanics = new MechanicsRegistry(new Map([[SRD_MECHANICS_ID, srdMechanics]]));
