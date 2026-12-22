import { describe, expect, it } from 'vitest';
import type { DerivedStats } from '../../../src/domain/character/DerivedStats';
import { deriveStats } from '../../../src/domain/character/deriveStats';
import type { DerivationPolicy } from '../../../src/domain/mechanics/DerivationPolicy';
import { MechanicsError } from '../../../src/domain/mechanics/MechanicsError';
import {
  type MechanicsPolicies,
  MechanicsRegistry,
  srdMechanics,
  standardMechanics,
} from '../../../src/domain/mechanics/MechanicsRegistry';
import { srdAdvancement } from '../../../src/domain/mechanics/srd/srdAdvancement';
import { srdCombat } from '../../../src/domain/mechanics/srd/srdCombat';
import { srdDerivation } from '../../../src/domain/mechanics/srd/srdDerivation';
import { srdHomebrew } from '../../../src/domain/mechanics/srd/srdHomebrew';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { srdNeeds } from '../../../src/domain/mechanics/srd/srdNeeds';
import { srdPerception } from '../../../src/domain/mechanics/srd/srdPerception';
import { srdRest } from '../../../src/domain/mechanics/srd/srdRest';
import { srdSheetLayout } from '../../../src/domain/mechanics/srd/srdSheetLayout';
import { srdVision } from '../../../src/domain/mechanics/srd/srdVision';
import { classLevels, makeCharacter, srdProfile } from '../character/characterFixtures';

const profile = await srdProfile();

describe('MechanicsRegistry', () => {
  it('gives the policies of the mechanics a profile plays by', () => {
    const policies: MechanicsPolicies = {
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
    const registry = new MechanicsRegistry(new Map([['house', policies]]));
    expect(registry.forProfile({ mechanicsId: 'house' })).toBe(policies);
  });

  it('refuses mechanics it does not know', () => {
    const registry = new MechanicsRegistry(new Map());
    expect(() => registry.forProfile({ mechanicsId: 'house' })).toThrow(MechanicsError);
    expect(() => registry.forProfile({ mechanicsId: 'house' })).toThrow(
      'The profile uses unknown mechanics "house"',
    );
  });

  it('knows the mechanics of the SRD profile', () => {
    expect(profile.mechanicsId).toBe('srd-5.2');
    expect(standardMechanics.forProfile(profile)).toBe(srdMechanics);
    expect(srdMechanics.derivation).toBe(srdDerivation);
    expect(srdMechanics.advancement).toBe(srdAdvancement);
    expect(srdMechanics.sheet).toBe(srdSheetLayout);
    expect(srdMechanics.movement).toBe(srdMovement);
    expect(srdMechanics.vision).toBe(srdVision);
    expect(srdMechanics.combat).toBe(srdCombat);
    expect(srdMechanics.perception).toBe(srdPerception);
    expect(srdMechanics.rest).toBe(srdRest);
    expect(srdMechanics.needs).toBe(srdNeeds);
  });
});

describe('deriveStats', () => {
  const character = makeCharacter({ classes: [classLevels('wizard', 1)] });

  it('derives with the SRD mechanics by default', () => {
    expect(deriveStats(character, profile)).toEqual(srdDerivation.derive(character, profile));
    expect(deriveStats(character, profile).maxHitPoints).toBe(6);
  });

  it('derives with the policy that the registry holds for the profile', () => {
    const marker = { totalLevel: 42 } as DerivedStats;
    const derivation: DerivationPolicy = { derive: () => marker };
    const registry = new MechanicsRegistry(new Map([['srd-5.2', { ...srdMechanics, derivation }]]));
    expect(deriveStats(character, profile, registry)).toBe(marker);
  });

  it('is refused for mechanics the registry lacks', () => {
    expect(() => deriveStats(character, profile, new MechanicsRegistry(new Map()))).toThrow(
      MechanicsError,
    );
  });
});
