// Generated from src/application/character/wizard/summary.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { backgroundToolIds, classToolIds, featureLanguageIds } from '../../../domain/rules/grants.ts';
import type { RuleProfile } from '../../../domain/rules/RuleProfile.ts';
import { nameOf } from '../../compendium/format.ts';
import { andList } from '../../shared/lists.ts';
import { classOf } from './catalogue.ts';
import type { WizardDraft } from './draft.ts';
import { chosenPackages, coinsText, equipmentLabels, packagesOf } from './equipment.ts';
import { nameOfSubject } from './names.ts';
import { backgroundOf, originFeats } from './origin.ts';
import type { Preview } from './preview.ts';
import { speciesCantripIds } from './spells.ts';

export type Fact = readonly [label: string, value: string];

/** What the sheet of the draft says besides its numbers; only the facts the draft has so far. */
export function summaryFacts(draft: WizardDraft, profile: RuleProfile, preview: Preview): Fact[] {
  const { stats, character } = preview;
  const klass = classOf(profile, draft.classId);
  const background = backgroundOf(profile, draft.backgroundId);
  const named = (ids: readonly string[]): string =>
    andList(ids.map((id) => nameOfSubject(profile, id, null)));
  const feats = originFeats(draft, profile);
  const grantedTools = klass === null ? [] : classToolIds(klass);
  const backgroundTool =
    background === null ? [] : backgroundToolIds(background, draft.backgroundToolId);
  const tools = [
    ...new Set([
      ...grantedTools,
      ...draft.toolIds,
      ...backgroundTool,
      ...feats.flatMap(({ draft: picks }) => picks.toolIds),
    ]),
  ];
  const choices = Object.values(draft.featureChoices).flatMap((byChoice) =>
    Object.values(byChoice).flat(),
  );
  const speciesCantrips = speciesCantripIds(draft, profile);
  const spellLines = [
    speciesCantrips.length === 0 ? '' : `Trucos de la especie: ${named(speciesCantrips)}`,
    draft.spells.cantripIds.length === 0 ? '' : `Trucos: ${named(draft.spells.cantripIds)}`,
    draft.spells.spellbookIds.length === 0 ? '' : `Libro: ${named(draft.spells.spellbookIds)}`,
    draft.spells.preparedIds.length === 0 ? '' : `Preparados: ${named(draft.spells.preparedIds)}`,
    ...feats.map(({ feat, draft: picks }) =>
      picks.cantripIds.length + picks.spellIds.length === 0
        ? ''
        : `${feat.name}: ${named([...picks.cantripIds, ...picks.spellIds])}`,
    ),
  ].filter((line) => line !== '');
  const packages = packagesOf(chosenPackages(draft, klass, background));
  const equipment = equipmentLabels(draft, packages, profile);
  const languageIds = [
    profile.languageTables.standard.knownByAllId,
    ...(klass === null ? [] : featureLanguageIds(klass.features, 1)),
    ...draft.languageIds,
  ];
  const facts: [string, string][] = [
    [
      'Alineamiento',
      draft.alignmentId === null ? '' : nameOf(profile.alignments, draft.alignmentId),
    ],
    [
      'Salvaciones',
      stats === null
        ? ''
        : andList(
            stats.savingThrows
              .filter(({ proficient }) => proficient)
              .map(({ abilityId }) => nameOf(profile.abilities, abilityId)),
          ),
    ],
    [
      'Habilidades',
      stats === null
        ? ''
        : andList(
            stats.skills
              .filter(({ proficiency }) => proficiency !== 'none')
              .map(
                ({ skillId, proficiency }) =>
                  `${nameOf(profile.skills, skillId)}${proficiency === 'expertise' ? ' (pericia)' : ''}`,
              ),
          ),
    ],
    ['Herramientas', named(tools)],
    ['Idiomas', andList(languageIds.map((id) => nameOf(profile.languages, id)))],
    ['Dotes de origen', andList(feats.map(({ feat }) => feat.name))],
    ['Opciones de clase', named(choices)],
    ['Maestrías con armas', named(draft.masteryIds)],
    ['Conjuros', spellLines.join('; ')],
    ['Equipo', andList(equipment)],
    ['Monedas', character === null ? '' : coinsText(character.coins, profile.currencies)],
  ];
  return facts.filter(([, value]) => value !== '');
}
