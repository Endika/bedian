// Generated from src/application/character/wizard/cleared.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { andList } from '../../compendium/format.ts';
import type { Cleared, FeatDraft, RootChoice, WizardDraft } from './draft.ts';

type Group = readonly [label: string, held: (draft: WizardDraft) => unknown];

const picksOf = ({ abilityId, cantripIds, spellIds, skillIds, toolIds }: FeatDraft) => [
  abilityId,
  cantripIds,
  spellIds,
  skillIds,
  toolIds,
];

const GROUPS: Readonly<Record<RootChoice, readonly Group[]>> = {
  class: [
    ['habilidades', (draft) => draft.skillIds],
    ['pericia', (draft) => draft.expertiseSkillIds],
    ['herramientas', (draft) => draft.toolIds],
    ['opciones de clase', (draft) => draft.featureChoices],
    ['maestrías con armas', (draft) => draft.masteryIds],
    ['paquete de equipo de la clase', (draft) => draft.classPackageId],
    ['objetos elegidos del equipo', (draft) => draft.categoryItems],
    ['compras', (draft) => draft.purchases],
    ['conjuros', (draft) => draft.spells],
  ],
  background: [
    ['mejora de características', (draft) => [draft.increasePlusTwo, draft.increasePlusOne]],
    ['herramienta del trasfondo', (draft) => draft.backgroundToolId],
    ['paquete de equipo del trasfondo', (draft) => draft.backgroundPackageId],
    ['objetos elegidos del equipo', (draft) => draft.categoryItems],
    ['compras', (draft) => draft.purchases],
    ['conjuros de la dote del trasfondo', (draft) => picksOf(draft.backgroundFeat)],
  ],
  species: [
    ['elecciones de la especie', (draft) => draft.speciesChoices],
    ['aptitud mágica de la especie', (draft) => draft.speciesAbility],
    ['dote de la especie', (draft) => picksOf(draft.speciesFeat)],
  ],
};

const isEmpty = (value: unknown): boolean => {
  if (value === null) return true;
  return typeof value === 'object' ? Object.values(value).every(isEmpty) : false;
};

/** The picks that held something before the change and no longer do; null when nothing was lost. */
export function clearedBy(
  cause: RootChoice,
  before: WizardDraft,
  after: WizardDraft,
): Cleared | null {
  const fields = GROUPS[cause]
    .filter(
      ([, held]) =>
        !isEmpty(held(before)) && JSON.stringify(held(before)) !== JSON.stringify(held(after)),
    )
    .map(([label]) => label);
  return fields.length === 0 ? null : { cause, fields };
}

const CAUSE: Readonly<Record<RootChoice, string>> = {
  class: 'clase',
  background: 'trasfondo',
  species: 'especie',
};

/** The notice for what a change of class, background or species took out of the draft. */
export function clearedMessage({ cause, fields }: Cleared): string {
  return `Al cambiar de ${CAUSE[cause]} se han quitado: ${andList(fields)}.`;
}
