import type {
  Condition,
  CreatureSize,
  CreatureType,
  DamageType,
  Sense,
  SpeedMode,
} from '../../../domain/rules/RuleProfile.ts';
import { type Glossary, translate } from './glossary.ts';

/** The terms of the creature stat blocks, in the order of the Spanish alphabet that the SRD lists them in. */
export const DAMAGE_TYPE_IDS = [
  'acid',
  'bludgeoning',
  'slashing',
  'cold',
  'fire',
  'force',
  'necrotic',
  'piercing',
  'psychic',
  'radiant',
  'lightning',
  'thunder',
  'poison',
] as const;

export const CONDITION_IDS = [
  'grappled',
  'restrained',
  'frightened',
  'stunned',
  'exhaustion',
  'blinded',
  'prone',
  'deafened',
  'poisoned',
  'charmed',
  'incapacitated',
  'unconscious',
  'invisible',
  'paralyzed',
  'petrified',
] as const;

export const CREATURE_TYPE_IDS = [
  'aberration',
  'construct',
  'beast',
  'celestial',
  'ooze',
  'dragon',
  'elemental',
  'fey',
  'giant',
  'humanoid',
  'fiend',
  'monstrosity',
  'undead',
  'plant',
] as const;

/** From the smallest to the largest. */
export const CREATURE_SIZE_IDS = [
  'tiny',
  'small',
  'medium',
  'large',
  'huge',
  'gargantuan',
] as const;

/** Walking first, then the other ways in the order of the Spanish names. */
export const SPEED_MODE_IDS = ['walk', 'burrow', 'swim', 'climb', 'fly'] as const;

/** The SRD gives a speed on foot without a label, so walking has no Spanish name. */
const LABELLED_SPEED_MODE_IDS = SPEED_MODE_IDS.filter((id) => id !== 'walk');

export const SENSE_IDS = ['tremorsense', 'blindsight', 'darkvision', 'truesight'] as const;

type TermGroup =
  | 'damageTypes'
  | 'conditions'
  | 'creatureTypes'
  | 'creatureSizes'
  | 'speedModes'
  | 'senses';

const IDS_BY_GROUP: Readonly<Record<TermGroup, readonly string[]>> = {
  damageTypes: DAMAGE_TYPE_IDS,
  conditions: CONDITION_IDS,
  creatureTypes: CREATURE_TYPE_IDS,
  creatureSizes: CREATURE_SIZE_IDS,
  speedModes: LABELLED_SPEED_MODE_IDS,
  senses: SENSE_IDS,
};

function named(group: TermGroup, glossary: Glossary): { id: string; name: string }[] {
  return IDS_BY_GROUP[group].map((id) => ({ id, name: translate(glossary, group, id).name }));
}

export const mapDamageTypes = (glossary: Glossary): DamageType[] =>
  DAMAGE_TYPE_IDS.map((id) => ({ id, ...translate(glossary, 'damageTypes', id) }));

/** The text of a condition is the one of its entry in the rules glossary. */
export const mapConditions = (glossary: Glossary): Condition[] =>
  CONDITION_IDS.map((id) => ({
    id,
    name: translate(glossary, 'conditions', id).name,
    description: translate(glossary, 'rules', id).description,
  }));

export const mapCreatureTypes = (glossary: Glossary): CreatureType[] =>
  named('creatureTypes', glossary);

export const mapCreatureSizes = (glossary: Glossary): CreatureSize[] =>
  named('creatureSizes', glossary);

export const mapSpeedModes = (glossary: Glossary): SpeedMode[] => [
  { id: 'walk', name: '' },
  ...named('speedModes', glossary),
];

export const mapSenses = (glossary: Glossary): Sense[] => named('senses', glossary);

/** Refuses a Spanish name of a term the stat blocks do not use: the list changed. */
export function assertCreatureTermsUsed(glossary: Glossary): void {
  for (const [group, ids] of Object.entries(IDS_BY_GROUP)) {
    for (const id of Object.keys(glossary[group as TermGroup])) {
      if (!ids.includes(id)) {
        throw new Error(`The Spanish name "${id}" of ${group} matches no term`);
      }
    }
  }
}
