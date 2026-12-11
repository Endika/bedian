import { baseScores } from '../../../application/character/wizard/abilities';
import { classOf } from '../../../application/character/wizard/catalogue';
import { ABILITY_IDS, type WizardDraft } from '../../../application/character/wizard/draft';
import { genderedName } from '../../../application/character/wizard/names';
import { backgroundOf, speciesOf } from '../../../application/character/wizard/origin';
import type { Preview } from '../../../application/character/wizard/preview';
import { summaryFacts } from '../../../application/character/wizard/summary';
import {
  abilityAbbreviation,
  formatMetres,
  formatSigned,
  nameOf,
} from '../../../application/compendium/format';
import { abilityModifier } from '../../../domain/rules/abilityModifier';
import type { RuleProfile } from '../../../domain/rules/RuleProfile';
import { Facts } from '../compendium/parts';

interface Props {
  readonly profile: RuleProfile;
  readonly draft: WizardDraft;
  readonly preview: Preview;
  /** The long form for the summary step: skills, languages and equipment too. */
  readonly detailed?: boolean;
}

function Abilities({ profile, draft, preview }: Props) {
  const base = baseScores(draft, profile);
  return (
    <ul class="wz-abilities-mini" aria-label="Características">
      {ABILITY_IDS.map((id) => {
        const derived = preview.stats?.abilities.find((entry) => entry.id === id);
        const score = derived === undefined ? base[id] : derived.score;
        return (
          <li key={id}>
            <abbr title={nameOf(profile.abilities, id)}>
              {abilityAbbreviation(profile.abilities, id)}
            </abbr>
            <strong>{score === null ? '—' : score}</strong>
            <span>{score === null ? '' : formatSigned(abilityModifier(score))}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function SheetPanel(props: Props) {
  const { profile, draft, preview, detailed } = props;
  const klass = classOf(profile, draft.classId);
  const species = speciesOf(profile, draft.speciesId);
  const background = backgroundOf(profile, draft.backgroundId);
  const { stats } = preview;
  const line = [
    klass === null ? null : genderedName(klass.name, draft.gender),
    species === null ? null : genderedName(species.forms, draft.gender),
    background === null ? null : genderedName(background.forms, draft.gender),
  ].filter((part) => part !== null);
  return (
    <div class="wz-sheet">
      <p class="wz-sheet-name">{draft.name.trim() === '' ? 'Sin nombre aún' : draft.name.trim()}</p>
      <p class="wz-sheet-line">{line.length === 0 ? 'Nivel 1' : `${line.join(' · ')} · nivel 1`}</p>
      <Abilities {...props} />
      {stats === null ? (
        <p class="wz-hint">La ficha irá apareciendo según elijas.</p>
      ) : (
        <Facts
          facts={[
            ['Puntos de golpe', String(stats.maxHitPoints)],
            ['Clase de armadura', String(stats.armorClass.value)],
            ['Iniciativa', formatSigned(stats.initiative)],
            ['Velocidad', formatMetres(stats.speed)],
            ['Competencia', formatSigned(stats.proficiencyBonus)],
            ['Percepción pasiva', String(stats.passivePerception)],
          ]}
        />
      )}
      {detailed ? <Facts facts={summaryFacts(draft, profile, preview)} /> : null}
    </div>
  );
}
