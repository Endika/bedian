// Generated from src/application/ai/buildContext.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, isShownToPlayers, shownFace } from '../../domain/board/BoardToken.ts';
import { canFight } from '../../domain/board/vitalStatus.ts';
import type { Dossier } from '../../domain/campaign/dossier/Dossier.ts';
import type { TableSettings } from '../../domain/campaign/tableSettings.ts';
import type { CombatBrief } from '../../domain/combat/CombatBrief.ts';
import type { RuleProfile } from '../../domain/rules/RuleProfile.ts';
import type { ContextBlock } from './GameMasterAI.ts';
import { GM_INSTRUCTIONS } from './gmInstructions.ts';
import { renderCombat } from './renderCombat.ts';
import {
  DOSSIER_UNREADABLE,
  renderCurrentPlace,
  renderDossier,
  renderElsewhere,
} from './renderDossier.ts';
import { type PartyMember, renderParty } from './renderParty.ts';
import { renderRules } from './renderRules.ts';
import { renderScene } from './renderScene.ts';
import { renderReplyLength, renderTableSettings } from './renderTableSettings.ts';
import { renderSummaries, renderTurns, type SessionSummary, type Turn } from './renderTurns.ts';
import type { SceneView } from './SceneView.ts';
import { estimateTokens, newestThatFit } from './tokenEstimate.ts';

/** Said again at the end of the scene, for the model tends to tell a walk without the call when it is only in the instructions. */
export const WALKS_ARE_MOVES =
  'The tokens stand where this scene says until move_token moves them. If your reply tells that somebody walks, goes back or arrives, it must carry the move_token that takes them there.';

export type ContextInput = {
  profile: RuleProfile;
  table: TableSettings;
  /** `'unreadable'` for a dossier that is stored but cannot be read. */
  dossier: Dossier | 'unreadable' | null;
  party: readonly PartyMember[];
  /** Oldest first. */
  summaries: readonly SessionSummary[];
  scene: SceneView;
  /** The background characters of the scene, already written; none when left out. */
  ambient?: string;
  /** The combat that is running as this reader is told it; none when there is no combat. */
  combat?: CombatBrief | null;
  /** Oldest first. */
  turns: readonly Turn[];
};

/**
 * Estimated tokens. Only the oldest turns and then the oldest summaries are ever dropped; the
 * instructions, the table settings, the rules, the dossier, the sheets and the scene are always sent whole.
 */
export type ContextBudget = {
  turns: number;
  summaries: number;
  /** The whole context; what the fixed blocks leave is shared by the summaries and the turns. */
  total: number;
};

const dossierText = (dossier: Dossier | 'unreadable'): string =>
  dossier === 'unreadable' ? DOSSIER_UNREADABLE : renderDossier(dossier);

const block = (kind: ContextBlock['kind'], content: string, cacheable: boolean): ContextBlock => ({
  kind,
  content,
  cacheable,
});

/** What tells the game master that a fight its own words began, or carried on, is not there. */
const namesOf = (foes: readonly BoardToken[]): string =>
  foes.map((foe) => `${JSON.stringify(shownFace(foe).label)} (${foe.id})`).join(', ');

const noCombat = (foes: readonly BoardToken[]): string =>
  [
    '# No combat is running',
    `Foes on their feet that the party sees now, even if the recent turns told otherwise: ${namesOf(foes)}.`,
    'Nobody has a turn and there is no initiative, whatever the recent turns told. Before anybody strikes a blow, call start_combat; never play an attack with request_roll, creature_roll or apply_damage.',
  ].join('\n');

const stillFighting = (foes: readonly BoardToken[]): string =>
  `# The combat goes on\nFoes on their feet now, whatever the recent turns told of a fall: ${namesOf(foes)}. Whoever strikes at one of them strikes at it, not at another.`;

const isFoeInSight = (token: BoardToken): boolean =>
  token.side === 'foe' && isShownToPlayers(token) && canFight(token);

/** Read after the turns: a game master that has denied a foe goes on denying it when its own words come last. */
const foesNow = ({ combat, scene }: ContextInput): string[] => {
  const foes = scene.tokens.filter(isFoeInSight);
  if (foes.length === 0) return [];
  return [combat ? stillFighting(foes) : noCombat(foes)];
};

const A_FALL = /inconscient/i;

/** Read after the turns too: whoever has got up since a fall they tell goes on lying there for the game master. In a combat its own block says who stands. */
const partyNow = ({ combat, party, scene, turns }: ContextInput): string[] => {
  if (combat || !turns.some(({ text }) => A_FALL.test(text))) return [];
  const lying = scene.tokens
    .filter(({ conditions }) => conditions.includes('unconscious'))
    .map(({ id }) => id);
  const awake = party
    .filter(
      ({ character, tokenId }) =>
        character.hitPoints.current > 0 && !lying.includes(tokenId as string),
    )
    .map(({ character }) => JSON.stringify(character.name));
  return awake.length === 0
    ? []
    : [
        `# The party now\n${awake.join(', ')}: awake, on their feet and with hit points left. If the recent turns told one of them unconscious, dying or bleeding, that is over: they need no help, no stabilizing and no death saving throw, and they do what their players say.`,
      ];
};

/** Read after the turns too: what a spell goes on doing is forgotten when it is only on the sheet of its caster. */
const spellsNow = ({ party, scene }: ContextInput): string[] => {
  const played = scene.kept ?? [];
  const byServer = played.map(({ casterId, name, when }) => {
    const caster = scene.tokens.find(({ id }) => id === casterId);
    return `${JSON.stringify(name)} of ${JSON.stringify(caster?.label ?? casterId)}, as each turn ${when === 'start' ? 'begins' : 'ends'}`;
  });
  const byHand = party.flatMap(({ character, tokenId, concentration }) =>
    concentration && !played.some(({ casterId }) => casterId === tokenId)
      ? [`${JSON.stringify(character.name)} keeps up ${concentration.spellId}`]
      : [],
  );
  if (byServer.length + byHand.length === 0) return [];
  return [
    [
      '# Spells in force now',
      ...(byServer.length === 0
        ? []
        : [
            `The server plays these by itself in a combat, save and damage and condition, and writes them in the record: ${byServer.join('; ')}. Never play that again: only narrate it. Send lasting_effect again when its caster moves the area or changes whom it reaches.`,
          ]),
      ...(byHand.length === 0
        ? []
        : [
            `${byHand.join(', ')}. In a combat each goes on acting only on the creature that has the turn now, and only if its rules, on the sheet of its caster, hurt or hinder whoever begins or ends a turn in it or beside it: write that down with lasting_effect, so that the server plays it from now on.`,
          ]),
      'Any other spell of concentration that the recent turns tell of has ended.',
    ].join('\n'),
  ];
};

/**
 * What the game master reads, in a fixed order: the stable prefix (instructions, table settings, rules,
 * dossier and the summaries of the sessions before; `cacheable`), then what changes now and then (sheets) and
 * what changes every turn (scene, turns, and out of a combat the other places, who of the party has got up from a fall and the foes in sight, and always the spells that are kept up). The prefix depends only on the profile, the table settings, the dossier
 * and the summaries, which change when a session is closed or corrected, so a provider adapter can put its cache
 * point after the last cacheable block and hit it from the second turn on.
 * Blocks with nothing to say are left out.
 */
export function buildContext(input: ContextInput, budget: ContextBudget): ContextBlock[] {
  const { profile } = input;
  const prefix = [
    block('rules', GM_INSTRUCTIONS, true),
    block(
      'rules',
      `${renderTableSettings(input.table)}\n${renderReplyLength(input.table.replyLength)}`,
      true,
    ),
    block('rules', renderRules(profile), true),
    ...(input.dossier === null ? [] : [block('rules', dossierText(input.dossier), true)]),
  ];
  const summariesBlock = (kept: readonly SessionSummary[]) =>
    kept.length === 0 ? [] : [block('rules', renderSummaries(kept), true)];
  const party = block('scene', renderParty(input.party, profile, input.table.distanceUnit), false);
  const where = renderCurrentPlace(input.dossier, input.scene.mapId);
  const ambient = input.ambient ? [block('scene', input.ambient, false)] : [];
  const combat = input.combat
    ? [block('scene', renderCombat(input.combat, input.table.distanceUnit), false)]
    : [];
  const elsewhere = input.combat ? null : renderElsewhere(input.dossier, input.scene.mapId);
  const last = [
    ...(elsewhere === null ? [] : [elsewhere]),
    ...foesNow(input),
    ...partyNow(input),
    ...spellsNow(input),
  ].map((content) => block('scene', content, false));
  const sceneOf = (view: SceneView) =>
    block(
      'scene',
      [renderScene(view, profile.monsters, input.table.distanceUnit), where, WALKS_ARE_MOVES]
        .filter((part) => part !== null)
        .join('\n'),
      false,
    );
  const costOf = (blocks: readonly ContextBlock[]) =>
    blocks.reduce((sum, b) => sum + estimateTokens(b.content), 0);
  const fixedWith = (scene: ContextBlock) =>
    costOf([...prefix, party, scene, ...ambient, ...combat, ...last]);

  // The objects of the scene are the first thing to go when the blocks that are always sent already fill the context.
  let scene = sceneOf(input.scene);
  let fixed = fixedWith(scene);
  if (fixed > budget.total) {
    // Stryker disable next-line ArrayDeclaration: equivalent, an entry that is no prop is never written
    scene = sceneOf({ ...input.scene, props: [] });
    fixed = fixedWith(scene);
  }

  let summaries = newestThatFit(input.summaries, renderSummaries, budget.summaries);
  let turns: readonly Turn[] = [];
  const room = budget.total - fixed - costOf(summariesBlock(summaries));
  // Stryker disable next-line EqualityOperator: equivalent, with no room no turn fits and the summaries recomputed below are the same
  if (room >= 0) {
    turns = newestThatFit(input.turns, renderTurns, Math.min(budget.turns, room));
  } else {
    summaries = newestThatFit(
      input.summaries,
      renderSummaries,
      Math.min(budget.summaries, budget.total - fixed),
    );
  }

  return [
    ...prefix,
    ...summariesBlock(summaries),
    party,
    scene,
    ...ambient,
    ...combat,
    ...(turns.length === 0 ? [] : [block('turns', renderTurns(turns), false)]),
    ...last,
  ];
}
