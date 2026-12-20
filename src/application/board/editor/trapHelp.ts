import { TRAP_ABILITIES, type Trap, type TrapAbility } from '../../../domain/board/GridMap';
import { SRD_TRAPS, type SrdTrap } from '../../../domain/board/secrets/srdTraps';
import { sameTrap } from '../../../domain/board/traps';

const TRAP_ABILITY_LABELS: Readonly<Record<TrapAbility, string>> = {
  str: 'Fuerza',
  dex: 'Destreza',
  con: 'Constitución',
  int: 'Inteligencia',
  wis: 'Sabiduría',
  cha: 'Carisma',
};

export const TRAP_ABILITY_OPTIONS = TRAP_ABILITIES.map((value) => ({
  value,
  label: TRAP_ABILITY_LABELS[value],
}));

/** The types of damage of the rules, with the names the table gives them. */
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

/** What a trap that is made by hand does until it is changed: a Dexterity save against 1d6 of damage. */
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

/** Which of the choices of the trap picker a trap is: none, one of the SRD or one made by hand. */
export function trapChoice(trap: Trap | undefined): string {
  if (trap === undefined) return NO_TRAP_CHOICE;
  return SRD_TRAPS.find((srd) => sameTrap(srd.trap, trap))?.id ?? CUSTOM_TRAP_CHOICE;
}

export const srdTrapById = (id: string): SrdTrap | undefined =>
  SRD_TRAPS.find((srd) => srd.id === id);
