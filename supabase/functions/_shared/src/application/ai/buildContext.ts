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

/** With it only in the instructions, the model tends to tell a walk without the call. */
export const WALKS_ARE_MOVES =
  'The tokens stand where this scene says until move_token moves them. If your reply tells that somebody walks, goes back or arrives, it must carry the move_token that takes them there.';

export type ContextInput = {
  profile: RuleProfile;
  table: TableSettings;
  /** `'unreadable'`: stored but cannot be read. */
  dossier: Dossier | 'unreadable' | null;
  party: readonly PartyMember[];
  /** Oldest first. */
  summaries: readonly SessionSummary[];
  scene: SceneView;
  ambient?: string;
  /** None without a combat. */
  combat?: CombatBrief | null;
  /** Oldest first. */
  turns: readonly Turn[];
};

/** Estimated tokens; only the oldest turns, then summaries, are ever dropped. */
export type ContextBudget = {
  turns: number;
  summaries: number;
  /** What the fixed blocks leave is shared by summaries and turns. */
  total: number;
};

const dossierText = (dossier: Dossier | 'unreadable'): string =>
  dossier === 'unreadable' ? DOSSIER_UNREADABLE : renderDossier(dossier);

const block = (kind: ContextBlock['kind'], content: string, cacheable: boolean): ContextBlock => ({
  kind,
  content,
  cacheable,
});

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

/** After the turns: a model that denied a foe goes on denying it when its own words come last. */
const foesNow = ({ combat, scene }: ContextInput): string[] => {
  const foes = scene.tokens.filter(isFoeInSight);
  if (foes.length === 0) return [];
  return [combat ? stillFighting(foes) : noCombat(foes)];
};

const A_FALL = /inconscient/i;

/** After the turns: a fallen one who got up otherwise stays down for the model. */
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

/** After the turns, or what a spell goes on doing is forgotten. */
const spellsNow = ({ party, scene }: ContextInput): string[] => {
  const played = scene.kept ?? [];
  const nameOf = (tokenId: string) =>
    JSON.stringify(scene.tokens.find(({ id }) => id === tokenId)?.label ?? tokenId);
  const byServer = played.map(({ casterId, name, when, targetIds }) => {
    const acts =
      when === 'hit'
        ? `with each hit of its caster on ${(targetIds as readonly string[]).map(nameOf).join(', ')}`
        : `as each turn ${when === 'start' ? 'begins' : 'ends'}`;
    return `${JSON.stringify(name)} of ${nameOf(casterId)}, ${acts}`;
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

/** Stable `cacheable` blocks come first, so an adapter can cache that prefix. */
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

  // Scene objects go first when the fixed blocks already fill the context.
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
