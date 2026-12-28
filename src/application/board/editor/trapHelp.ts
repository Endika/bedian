import { TRAP_ABILITIES, type Trap } from '../../../domain/board/GridMap';
import { KNOWN_TRAPS } from '../../../domain/board/secrets/knownTraps';
import type { SrdTrap } from '../../../domain/board/secrets/srdTraps';
import { sameTrap } from '../../../domain/board/traps';
import { ABILITY_NAMES } from '../../../domain/mechanics/abilityNames';

export const TRAP_ABILITY_OPTIONS = TRAP_ABILITIES.map((value) => ({
  value,
  label: ABILITY_NAMES[value],
}));

export const TRAP_DAMAGE_TYPES: readonly { value: string; label: string }[] = [
  { value: 'acid', label: 'Ácido' },
  { value: 'bludgeoning', label: 'Contundente' },
  { value: 'cold', label: 'Frío' },
  { value: 'fire', label: 'Fuego' },
  { value: 'force', label: 'Fuerza' },
  { value: 'lightning', label: 'Relámpago' },
  { value: 'necrotic', label: 'Necrótico' },
  { value: 'piercing', label: 'Perforante' },
  { value: 'poison', label: 'Veneno' },
  { value: 'psychic', label: 'Psíquico' },
  { value: 'radiant', label: 'Radiante' },
  { value: 'slashing', label: 'Cortante' },
  { value: 'thunder', label: 'Trueno' },
];

/** Until changed: a Dexterity save against 1d6. */
export const DEFAULT_TRAP: Trap = {
  abilityId: 'dex',
  dc: 12,
  damage: '1d6',
  damageTypeId: 'bludgeoning',
  halfOnSuccess: true,
  conditionId: null,
  rearms: false,
};

export const NO_TRAP_CHOICE = '';
export const CUSTOM_TRAP_CHOICE = 'custom';

export function trapChoice(trap: Trap | undefined): string {
  if (trap === undefined) return NO_TRAP_CHOICE;
  return KNOWN_TRAPS.find((srd) => sameTrap(srd.trap, trap))?.id ?? CUSTOM_TRAP_CHOICE;
}

export const srdTrapById = (id: string): SrdTrap | undefined =>
  KNOWN_TRAPS.find((srd) => srd.id === id);
