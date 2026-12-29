import { expect, test } from 'vitest';
import { masteryLine } from '../../../src/application/character/masteryLine';
import type { Weapon } from '../../../src/domain/rules/RuleProfile';
import { srdProfile } from '../../domain/character/characterFixtures';

const profile = await srdProfile();

test.each([
  ['cleave', 'Hender: si aciertas, puedes atacar también a otra criatura que esté al lado.'],
  ['graze', 'Rozar: aunque falles, haces un poco de daño.'],
  ['nick', 'Mellar: el ataque extra con un arma ligera no gasta tu acción adicional.'],
  ['push', 'Empujar: si aciertas, puedes empujar 3\u00a0m a tu objetivo.'],
  ['sap', 'Debilitar: si aciertas, tu objetivo tiene desventaja en su próximo ataque.'],
  ['slow', 'Ralentizar: si hieres, puedes quitarle 3\u00a0m de velocidad a tu objetivo.'],
  ['topple', 'Derribar: si aciertas, puedes intentar derribar a tu objetivo.'],
  ['vex', 'Molestar: si hieres, tienes ventaja en tu próximo ataque contra ese objetivo.'],
])('the mastery %s says in few words what it does', (mastery, line) => {
  const weapon = profile.weapons.find((one) => one.mastery === mastery) as Weapon;
  expect(masteryLine(profile, weapon)).toBe(line);
});
