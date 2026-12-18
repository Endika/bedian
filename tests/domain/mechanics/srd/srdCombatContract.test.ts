import { srdCombat } from '../../../../src/domain/mechanics/srd/srdCombat';
import { srdProfile } from '../../character/characterFixtures';
import { describeCombatPolicy } from '../combatContract';

describeCombatPolicy('srdCombat', srdCombat, await srdProfile());
