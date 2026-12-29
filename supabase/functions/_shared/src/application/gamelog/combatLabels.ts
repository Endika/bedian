// Generated from src/application/gamelog/combatLabels.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CombatActionId, CombatOutcome } from './combatEvents.ts';

const DAMAGE_PHRASES: ReadonlyMap<string, string> = new Map([
  ['acid', 'ácido'],
  ['bludgeoning', 'contundente'],
  ['cold', 'de frío'],
  ['fire', 'de fuego'],
  ['force', 'de fuerza'],
  ['lightning', 'de relámpago'],
  ['necrotic', 'necrótico'],
  ['piercing', 'perforante'],
  ['poison', 'de veneno'],
  ['psychic', 'psíquico'],
  ['radiant', 'radiante'],
  ['slashing', 'cortante'],
  ['thunder', 'de trueno'],
]);

const CONDITION_PHRASES: ReadonlyMap<string, string> = new Map([
  ['blinded', 'cegado'],
  ['charmed', 'hechizado'],
  ['deafened', 'ensordecido'],
  ['exhaustion', 'cansado'],
  ['frightened', 'asustado'],
  ['grappled', 'agarrado'],
  ['incapacitated', 'incapacitado'],
  ['invisible', 'invisible'],
  ['paralyzed', 'paralizado'],
  ['petrified', 'petrificado'],
  ['poisoned', 'envenenado'],
  ['prone', 'derribado'],
  ['restrained', 'apresado'],
  ['stunned', 'aturdido'],
  ['unconscious', 'inconsciente'],
]);

const ACTION_PHRASES: Readonly<Record<CombatActionId, string>> = {
  dash: 'esprinta',
  disengage: 'se destraba',
  dodge: 'esquiva',
  grapple: 'intenta un agarre',
  'knock-down': 'intenta un derribo',
  push: 'intenta un empujón',
  'second-wind': 'toma aliento',
  'action-surge': 'usa Acción súbita y recupera su acción',
  rage: 'entra en furia',
  'bonus-dash': 'esprinta con su acción adicional',
  'bonus-disengage': 'se destraba con su acción adicional',
  'patient-defense': 'usa Defensa paciente: esquiva y se destraba',
  'step-of-the-wind': 'usa Paso del viento: esprinta y se destraba',
  'bardic-inspiration': 'da un dado de Inspiración bárdica',
  'channel-divinity': 'canaliza divinidad',
  'wild-shape': 'usa Forma salvaje',
  'innate-sorcery': 'desata su Hechicería innata',
  'lay-on-hands': 'impone las manos',
  'cure-poison': 'impone las manos para quitar un veneno',
  'bonus-strike': 'da un golpe con su acción adicional',
  'flurry-of-blows': 'lanza una Ráfaga de golpes',
  'flurry-strike': 'da otro golpe de la ráfaga',
  'breath-cone': 'exhala su aliento en un cono',
  'breath-line': 'exhala su aliento en una línea',
  'draconic-flight': 'despliega unas alas espectrales',
  stonecunning: 'siente las vibraciones de la piedra',
  'large-form': 'crece hasta un tamaño Grande',
  'clouds-jaunt': 'se teletransporta como un gigante de las nubes',
  'fires-burn': 'añade a su golpe la Abrasión del fuego',
  'frosts-chill': 'añade a su golpe el Frío de la escarcha',
  'hills-tumble': 'añade a su golpe la Caída de las colinas',
  'relentless-endurance': 'aguanta en pie con 1 punto de golpe por su Aguante incansable',
  'adrenaline-rush': 'usa Descarga de adrenalina: esprinta y gana puntos de golpe temporales',
  'reckless-attack':
    'ataca de forma temeraria: tiene ventaja con la Fuerza, y quien le ataque también',
};

export const VERDICT_WORDS = { hit: 'Impacta', miss: 'Falla', crit: '¡Crítico!' } as const;

export const OUTCOME_WORDS: ReadonlyMap<CombatOutcome | undefined, string> = new Map([
  ['hit', VERDICT_WORDS.hit],
  ['miss', VERDICT_WORDS.miss],
  ['crit', VERDICT_WORDS.crit],
  ['success', 'Supera'],
  ['failure', 'Falla'],
]);

/** An unknown type shows as its id. */
export const damagePhrase = (id: string): string => DAMAGE_PHRASES.get(id) ?? id;

/** An unknown condition shows as its id. */
export const conditionPhrase = (id: string): string => CONDITION_PHRASES.get(id) ?? id;

export const actionPhrase = (id: CombatActionId): string => ACTION_PHRASES[id];
