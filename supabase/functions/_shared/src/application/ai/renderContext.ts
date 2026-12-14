// Generated from src/application/ai/renderContext.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { isShownToPlayers } from '../../domain/board/BoardToken.ts';
import type { Character } from '../../domain/character/Character.ts';
import { deriveStats } from '../../domain/character/deriveStats.ts';
import type { CharacterClass, RuleProfile, Species } from '../../domain/rules/RuleProfile.ts';
import { isOpen, type RollMessage } from '../dice/RollMessage.ts';

/** What the campaign holds about itself; the dossier is subplan E's, so this is only what the context reads. */
export type CampaignDossier = {
  title: string;
  premise: string;
  /** Facts for the game master, secrets included. */
  notes: readonly string[];
};

export type PartyMember = { character: Character; tokenId: string | null };

export type SessionSummary = { session: number; text: string };

export type Turn = { author: string; text: string };

/** The map as far as the context needs it. It carries no GridMap, so no secret of the map can reach the model. */
export type SceneView = {
  location: string;
  mapWidth: number;
  mapHeight: number;
  cellFeet: number;
  /** All the tokens of the board; only those players are shown are written. */
  tokens: readonly BoardToken[];
  /** Recent rolls; only the public ones that are open are written. */
  rolls: readonly RollMessage[];
};

const signed = (value: number): string => (value >= 0 ? `+${value}` : `${value}`);

const list = (label: string, entries: readonly string[]): string =>
  `${label}: ${entries.join(', ')}`;

export function renderRules(profile: RuleProfile): string {
  return [
    `# Rules in play: ${profile.name}`,
    `Mechanics: ${profile.mechanicsId}. Base currency: ${profile.baseCurrencyId}. Maximum level: ${profile.maxLevel}.`,
    list(
      'Abilities',
      profile.abilities.map((a) => `${a.id} ${a.name}`),
    ),
    list(
      'Skills',
      profile.skills.map((s) => `${s.id} ${s.name} (${s.ability})`),
    ),
    list(
      'Classes',
      profile.classes.map((c) => `${c.id} ${c.name.masculine}`),
    ),
    list(
      'Species',
      profile.species.map((s) => `${s.id} ${s.name}`),
    ),
    list(
      'Conditions',
      profile.conditions.map((c) => c.name),
    ),
    list(
      'Damage types',
      profile.damageTypes.map((d) => d.name),
    ),
  ].join('\n');
}

export const renderDossier = (dossier: CampaignDossier): string =>
  [
    `# Campaign dossier: ${dossier.title}`,
    dossier.premise,
    ...dossier.notes.map((n) => `- ${n}`),
  ].join('\n');

function renderSheet({ character, tokenId }: PartyMember, profile: RuleProfile): string {
  // deriveStats has refused any species or class the profile does not know.
  const stats = deriveStats(character, profile);
  const species = profile.species.find((s) => s.id === character.speciesId) as Species;
  const classes = character.classes
    .map((c) => {
      const found = profile.classes.find((k) => k.id === c.classId) as CharacterClass;
      return `${found.name[character.grammaticalGender]} ${c.level}`;
    })
    .join(', ');
  const temporary =
    character.hitPoints.temporary > 0 ? ` (+${character.hitPoints.temporary} temporary)` : '';
  const lines = [
    `## ${character.name} (id ${character.id}${tokenId === null ? '' : `, token ${tokenId}`}): ${species.name}, ${classes}`,
    `HP ${character.hitPoints.current}/${stats.maxHitPoints}${temporary}, AC ${stats.armorClass.value}, speed ${stats.speed} m, initiative ${signed(stats.initiative)}, proficiency ${signed(stats.proficiencyBonus)}, passive Perception ${stats.passivePerception}`,
    list(
      'Abilities',
      stats.abilities.map((a) => `${a.id} ${a.score} (${signed(a.modifier)})`),
    ),
    list(
      'Saving throws',
      stats.savingThrows.map((s) => `${s.abilityId} ${signed(s.bonus)}${s.proficient ? '*' : ''}`),
    ),
    list(
      'Skills',
      stats.skills
        .filter((s) => s.proficiency !== 'none')
        .map((s) => `${s.skillId} ${signed(s.bonus)}`),
    ),
  ];
  const slots = stats.spellSlots
    .map((count, index) => (count > 0 ? `level ${index + 1}: ${count}` : null))
    .filter((entry) => entry !== null);
  if (slots.length > 0) lines.push(list('Spell slots', slots));
  if (character.personality !== null) {
    lines.push(`Personality: ${character.personality.traits}`);
  }
  return lines.join('\n');
}

export const renderParty = (party: readonly PartyMember[], profile: RuleProfile): string =>
  ['# Party', ...party.map((member) => renderSheet(member, profile))].join('\n');

export const renderSummaries = (summaries: readonly SessionSummary[]): string =>
  ['# Earlier sessions', ...summaries.map((s) => `Session ${s.session}: ${s.text}`)].join('\n');

/**
 * Who rolled, as the party knows them: the label of the token they rolled for when the party sees it.
 * A roll with no token, for a token out of sight or for one with no label is someone's.
 */
function rollerOf(roll: RollMessage, shown: ReadonlyMap<string | null, string>): string {
  return shown.get(roll.actorTokenId) || 'Someone';
}

function renderRoll(
  roll: RollMessage & { result: NonNullable<RollMessage['result']> },
  shown: ReadonlyMap<string | null, string>,
): string {
  const verdict =
    roll.result.success === null ? '' : roll.result.success ? ', success' : ', failure';
  return `- ${rollerOf(roll, shown)} rolled ${roll.spec} for "${roll.purpose}": ${roll.result.total}${verdict}`;
}

export function renderScene(scene: SceneView): string {
  const inSight = scene.tokens.filter(isShownToPlayers);
  const tokens = inSight.map(
    (t) => `- ${t.id} "${t.label}" (${t.side}) at ${t.x},${t.y}, size ${t.size}`,
  );
  const shown = new Map<string | null, string>(inSight.map((t) => [t.id, t.label]));
  const rolls = scene.rolls
    .filter(isOpen)
    .filter((r) => r.visibility === 'public')
    .map((r) => renderRoll(r, shown));
  return [
    '# Current scene, as the party sees it',
    `Location: ${scene.location}`,
    `Map: ${scene.mapWidth} by ${scene.mapHeight} cells, ${scene.cellFeet} feet each.`,
    'Tokens in sight (id, label, side, column and row of the top left cell):',
    ...tokens,
    ...(rolls.length > 0 ? ['Recent public rolls:', ...rolls] : []),
  ].join('\n');
}

export const renderTurns = (turns: readonly Turn[]): string =>
  ['# Recent turns, oldest first', ...turns.map((t) => `[${t.author}] ${t.text}`)].join('\n');
