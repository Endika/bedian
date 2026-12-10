import { srdDerivation } from '../../../../src/domain/mechanics/srd/srdDerivation';
import { classLevels, makeCharacter, srdProfile, worn } from '../../character/characterFixtures';
import { describeDerivationPolicy } from '../derivationContract';

const profile = await srdProfile();

describeDerivationPolicy('srdDerivation', srdDerivation, {
  profile,
  valid: [
    makeCharacter(),
    makeCharacter({ classes: [classLevels('wizard', 20)] }),
    makeCharacter({
      classes: [classLevels('paladin', 2), classLevels('warlock', 3, { hitPointRolls: [4] })],
      equipment: [worn('plate-armor'), worn('shield')],
    }),
    makeCharacter({
      classes: [classLevels('monk', 9, { subclassId: 'warrior-of-the-open-hand' })],
    }),
  ],
  refused: [
    { character: makeCharacter({ classes: [] }), reason: 'no-class' },
    {
      character: makeCharacter({ classes: [classLevels('artificer', 1)] }),
      reason: 'unknown-class',
    },
    { character: makeCharacter({ speciesId: 'tabaxi' }), reason: 'unknown-species' },
    {
      character: makeCharacter({ classes: [classLevels('fighter', 21)] }),
      reason: 'invalid-level',
    },
  ],
});
