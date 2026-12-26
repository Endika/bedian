// Generated from src/application/ai/renderScene.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  type BoardToken,
  isShownToPlayers,
  mayBeVoiced,
  shownToPlayers,
} from '../../domain/board/BoardToken.ts';
import { distanceFeet } from '../../domain/board/distance.ts';
import type { HpState } from '../../domain/board/hitPoints.ts';
import { ailmentsOf, DEATH_SAVE_LIMIT } from '../../domain/board/tokenConditions.ts';
import { statusOf } from '../../domain/board/vitalStatus.ts';
import type { DistanceUnit } from '../../domain/campaign/distanceUnit.ts';
import type { Monster } from '../../domain/rules/RuleProfile.ts';
import { creatureNote, speaksOf } from './creatureTongue.ts';
import { cellWords, quote } from './promptText.ts';
import { renderFound } from './renderFound.ts';
import { renderObjects } from './renderObjects.ts';
import { renderRolls } from './renderRolls.ts';
import type { SceneView } from './SceneView.ts';

/** What only the game master knows of the tokens, which the narration must keep from the players. */
function renderSecrets(tokens: readonly BoardToken[], monsters: readonly Monster[]): string[] {
  const secrets = tokens.flatMap((t) => [
    ...(t.hidden
      ? [
          `- token ${t.id} ${quote(t.label)} (${t.side}) at ${t.x},${t.y}, size ${t.size}, is hidden from the players until you reveal it${creatureNote(t, monsters)}`,
        ]
      : []),
    ...(t.copyOf === null
      ? []
      : [`- token ${t.id} is an illusory copy of token ${t.copyOf}, which is the real one`]),
    ...(t.cover === null
      ? []
      : [
          `- token ${t.id} is shown to the players as ${quote(t.cover.label)} (${t.cover.side}) but it really is ${quote(t.label)} (${t.side})${creatureNote(t, monsters)}`,
        ]),
  ]);
  return secrets.length === 0
    ? []
    : [
        'Secrets of the game master (the players do not know them: never reveal them in narration):',
        ...secrets,
      ];
}

const renderAway = (away: readonly BoardToken[]): string[] =>
  away.length === 0
    ? []
    : [
        'People of the story on the map but out of the sight of the party now (tell nothing they do without being seen; one who travels with the party goes along if you name it):',
        ...away.map((t) => `- ${t.id} ${quote(t.label)} at ${t.x},${t.y}`),
      ];

/** The day of the game, when the table keeps one, and who may spend hit dice while a short rest is open. */
const renderDay = ({ day, shortRest = [] }: SceneView): string[] => [
  ...(day === undefined ? [] : [`Day of the game: ${day}`]),
  ...(shortRest.length === 0
    ? []
    : [
        `A short rest is open: ${shortRest.map(quote).join(', ')} may spend hit dice, one at a time.`,
      ]),
];

const WOUND_TEXT: Readonly<Record<HpState, string>> = {
  unhurt: '',
  hurt: ', hurt',
  bloodied: ', badly hurt',
  down: '',
};

function awayFromParty(token: BoardToken, scene: SceneView, unit: DistanceUnit): string {
  if (token.side === 'party') return '';
  const [nearest] = scene.tokens
    .filter(({ side }) => side === 'party')
    .map(({ label, ...at }) => ({ label, feet: distanceFeet(scene, at, token) }))
    .sort((a, b) => a.feet - b.feet);
  return nearest === undefined
    ? ''
    : `, ${cellWords(nearest.feet, unit)} from ${quote(nearest.label)}`;
}

/** With the count of its death saves, which the model would otherwise make up. */
function fallenText(token: BoardToken): string {
  const status = statusOf(token);
  if (status === 'up') return '';
  if (status !== 'dying') return `, ${status}`;
  const { failures, successes } = token.deathSaves;
  return `, dying (death saves: ${failures} of ${DEATH_SAVE_LIMIT} failed, ${successes} of ${DEATH_SAVE_LIMIT} passed)`;
}

/**
 * `monsters` are the creatures of the rules: a token made from one of them says what it is, unless it
 * wears a disguise, whose truth is for the secrets of the game master.
 */
export function renderScene(
  scene: SceneView,
  monsters: readonly Monster[],
  unit: DistanceUnit,
): string {
  const seen = scene.tokens.filter(isShownToPlayers);
  const inSight = seen.map((token) => shownToPlayers(token, null));
  const tokens = seen.map((token) => {
    const t = shownToPlayers(token, null);
    const what = token.cover === null ? creatureNote(token, monsters) : '';
    const voice = mayBeVoiced(token, speaksOf(token, monsters)) ? ', may speak' : '';
    const fallen = fallenText(token);
    const wound = t.hpState === null ? '' : WOUND_TEXT[t.hpState];
    const ailments = ailmentsOf(t);
    const ailing = ailments.length === 0 ? '' : `, conditions ${ailments.join(' and ')}`;
    return `- ${t.id} "${t.label}" (${t.side}) at ${t.x},${t.y}, size ${t.size}${awayFromParty(token, scene, unit)}${fallen}${wound}${ailing}${what}${voice}`;
  });
  const shown = new Map<string | null, string>(inSight.map((t) => [t.id, t.label]));
  return [
    '# Current scene, as the party sees it',
    `Location: ${scene.location}`,
    ...renderDay(scene),
    `Map: ${scene.mapWidth} by ${scene.mapHeight} cells, ${cellWords(scene.cellFeet, unit)} each.`,
    'Each token that is not of the party says how far it is from the nearest of them. Between any other two there are as many cells as the larger of the gaps between their columns and between their rows: count them before you say how far anyone is.',
    'Tokens in sight (id, label, side, column and row of the top left cell). One that is dying, down, stable or dead says so; any other is on its feet, even if it was told fallen. One hurt since it came to the board says so too, and one that the story tells wounded still is, even if its line says nothing:',
    ...tokens,
    ...renderObjects(scene),
    ...renderFound(scene),
    ...(scene.rooms ? [scene.rooms] : []),
    ...(scene.doors ? [scene.doors] : []),
    ...(scene.ground ? [scene.ground] : []),
    ...renderRolls(scene, shown),
    ...renderAway(scene.away ?? []),
    ...renderSecrets(scene.tokens, monsters),
  ].join('\n');
}
