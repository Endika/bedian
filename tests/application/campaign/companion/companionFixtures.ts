import type { GeneratedCompanion } from '../../../../src/application/campaign/companion/CompanionWriter';
import {
  buildCompanion,
  readChoices,
} from '../../../../src/application/character/companion/buildCompanion';
import { profile } from '../../character/wizard/wizardHarness';

export const COMPANION_ID = '0f8fad5b-d9cb-469f-a165-70867728950e';

/** What a model answers for a gruff cleric. */
export const RAW_CLERIC = {
  name: 'Brunilda',
  gender: 'feminine',
  speciesId: 'dwarf',
  classId: 'cleric',
  subclassId: '',
  backgroundId: 'acolyte',
  alignmentId: 'lawful-neutral',
  abilityOrder: ['wis', 'con', 'str', 'cha', 'dex', 'int'],
  increases: { plusTwo: 'wis', plusOne: 'int' },
  skillIds: ['history', 'medicine'],
  personality: {
    traits: 'Gruñona, habla poco y siempre con el ceño fruncido.',
    ideals: 'Cuidar de quien no puede cuidarse solo.',
    bonds: 'Su viejo templo de montaña.',
    flaws: 'Desconfía de cualquiera que huela a sal.',
    fears: 'El mar abierto.',
    groupLine: 'Protege al grupo aunque jamás lo admita.',
  },
};

/** What the same model answers for a halfling rogue. */
export const RAW_ROGUE = {
  name: 'Pip Tejón',
  gender: 'masculine',
  speciesId: 'halfling',
  classId: 'rogue',
  subclassId: '',
  backgroundId: 'criminal',
  alignmentId: 'chaotic-neutral',
  abilityOrder: ['dex', 'con', 'cha', 'wis', 'int', 'str'],
  increases: { plusTwo: 'dex', plusOne: 'con' },
  skillIds: ['stealth', 'acrobatics', 'perception', 'sleight-of-hand'],
  personality: {
    traits: 'Bromista nervioso que silba cuando tiene miedo.',
    ideals: 'La libertad vale más que el oro.',
    bonds: 'Su banda de la infancia.',
    flaws: 'Roba cosas sin darse cuenta.',
    fears: 'La oscuridad total.',
    groupLine: 'Se agarra al brazo de quien lleve la antorcha.',
  },
};

export function companionFrom(raw: unknown, level: number, id = COMPANION_ID): GeneratedCompanion {
  const read = readChoices(raw, profile);
  if (!read.ok) throw new Error(`the fixture is not valid: ${JSON.stringify(read.issues)}`);
  const built = buildCompanion(read.choices, profile, level, () => id);
  if (!built.ok) throw new Error(`the fixture does not build: ${JSON.stringify(built.issues)}`);
  return built.companion;
}

/** The standard companion: the gruff cleric at level 3. */
export const makeCompanion = (): GeneratedCompanion => companionFrom(RAW_CLERIC, 3);
