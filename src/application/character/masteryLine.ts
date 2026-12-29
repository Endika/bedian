import type { RuleProfile, Weapon, WeaponMastery } from '../../domain/rules/RuleProfile';
import { nameOf } from '../compendium/format';

const LINES: Readonly<Record<WeaponMastery, string>> = {
  cleave: 'si aciertas, puedes atacar también a otra criatura que esté al lado',
  graze: 'aunque falles, haces un poco de daño',
  nick: 'el ataque extra con un arma ligera no gasta tu acción adicional',
  push: 'si aciertas, puedes empujar 3\u00a0m a tu objetivo',
  sap: 'si aciertas, tu objetivo tiene desventaja en su próximo ataque',
  slow: 'si hieres, puedes quitarle 3\u00a0m de velocidad a tu objetivo',
  topple: 'si aciertas, puedes intentar derribar a tu objetivo',
  vex: 'si hieres, tienes ventaja en tu próximo ataque contra ese objetivo',
};

/** The name of the mastery of a weapon, and in few words what it does. */
export const masteryLine = (profile: RuleProfile, { mastery }: Weapon): string =>
  `${nameOf(profile.weaponMasteries, mastery as WeaponMastery)}: ${LINES[mastery as WeaponMastery]}.`;
