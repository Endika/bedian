import { srdAdvancement } from '../../../../src/domain/mechanics/srd/srdAdvancement';
import { makeCharacter, srdProfile } from '../../character/characterFixtures';
import {
  clericCharacter,
  fighterCharacter,
  rogueCharacter,
  wizardCharacter,
} from '../../character/creationFixtures';
import { fighterAt, plainChoice, wizardAt } from '../../character/levelUpFixtures';
import { describeAdvancementPolicy } from '../advancementContract';

const profile = await srdProfile();

describeAdvancementPolicy('srdAdvancement', srdAdvancement, {
  profile,
  drafts: [
    fighterCharacter(),
    wizardCharacter(),
    clericCharacter(),
    rogueCharacter(),
    fighterCharacter({ hitPoints: { current: 1, temporary: 0 } }),
  ],
  unresolvableDrafts: [
    {
      draft: fighterCharacter({ speciesId: 'tabaxi' }),
      reason: 'unknown-species',
      subject: 'tabaxi',
    },
  ],
  characters: [fighterAt(1, 300), wizardAt(1, 300), fighterAt(1, 0), fighterAt(20, 999_999)],
  choices: [
    { character: fighterAt(1, 300), choice: plainChoice('fighter') },
    { character: fighterAt(1, 300), choice: plainChoice('wizard') },
    { character: fighterAt(1, 0), choice: plainChoice('fighter') },
  ],
  refusedCharacters: [
    { character: makeCharacter({ classes: [] }), reason: 'no-class' },
    { character: makeCharacter({ speciesId: 'tabaxi' }), reason: 'unknown-species' },
  ],
});
