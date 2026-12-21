import type { Lookups } from '../../../application/compendium/CompendiumRepository';
import { categoryCrumb } from '../../../application/compendium/categories';
import {
  abilityAbbreviation,
  damageModifiersText,
  formatSigned,
  joinNames,
  monsterChallengeText,
  monsterSensesText,
  monsterSpeedsText,
  monsterTypeLine,
  nameOf,
} from '../../../application/compendium/format';
import { listsSpells } from '../../../application/compendium/spellLinks';
import type { Monster, MonsterAbility, MonsterEntry } from '../../../domain/rules/RuleProfile';
import { useServices } from '../../services/ServicesProvider';
import { LoadedItem, Sheet, useSpellLinker } from './Detail';
import { CreatureImage, Facts } from './parts';
import { NamedText } from './RichText';

function LinkedEntry({ entry }: { entry: MonsterEntry }) {
  const linker = useSpellLinker();
  return <NamedText name={entry.name} text={entry.description} linker={linker} />;
}

function Entries({ title, entries }: { title: string; entries: readonly MonsterEntry[] }) {
  if (entries.length === 0) return null;
  return (
    <section class="statblock-section">
      <h2>{title}</h2>
      {entries.map((entry) =>
        listsSpells(entry.name) ? (
          <LinkedEntry key={entry.name} entry={entry} />
        ) : (
          <NamedText key={entry.name} name={entry.name} text={entry.description} />
        ),
      )}
    </section>
  );
}

function AbilityTable({
  abilities,
  lookups,
}: {
  abilities: readonly MonsterAbility[];
  lookups: Lookups;
}) {
  return (
    <table class="abilities">
      <thead>
        <tr>
          <th scope="col">Característica</th>
          <th scope="col">Punt.</th>
          <th scope="col">Mod.</th>
          <th scope="col">Salv.</th>
        </tr>
      </thead>
      <tbody>
        {abilities.map((ability) => (
          <tr key={ability.abilityId}>
            <th scope="row">
              <abbr title={nameOf(lookups.abilities, ability.abilityId)}>
                {abilityAbbreviation(lookups.abilities, ability.abilityId)}
              </abbr>
            </th>
            <td>{ability.score}</td>
            <td>{formatSigned(ability.modifier)}</td>
            <td>{formatSigned(ability.save)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function StatBlock({ monster, lookups }: { monster: Monster; lookups: Lookups }) {
  const extra: (readonly [string, string])[] = [
    [
      'Habilidades',
      monster.skills
        .map(
          (skill) => `${joinNames(lookups.skills, [skill.skillId])} ${formatSigned(skill.bonus)}`,
        )
        .join(', '),
    ],
    ['Vulnerabilidades', damageModifiersText(monster.damageVulnerabilities, lookups)],
    ['Resistencias', damageModifiersText(monster.damageResistances, lookups)],
    ['Inmunidades al daño', damageModifiersText(monster.damageImmunities, lookups)],
    [
      'Inmunidades a estados',
      monster.conditionImmunities
        .map(
          (immunity) =>
            `${joinNames(lookups.conditions, [immunity.conditionId])}${immunity.note === null ? '' : ` (${immunity.note})`}`,
        )
        .join(', '),
    ],
    ['Equipo', monster.gear.join(', ')],
  ];
  return (
    <>
      <Facts
        facts={[
          ['CA', String(monster.armorClass)],
          [
            'Iniciativa',
            `${formatSigned(monster.initiative.modifier)} (${monster.initiative.score})`,
          ],
          ['PG', `${monster.hitPoints.average} (${monster.hitPoints.formula})`],
          ['Velocidad', monsterSpeedsText(monster, lookups)],
        ]}
      />
      <div class="ability-tables">
        <AbilityTable abilities={monster.abilities.slice(0, 3)} lookups={lookups} />
        <AbilityTable abilities={monster.abilities.slice(3)} lookups={lookups} />
      </div>
      <Facts
        facts={[
          ...extra.filter(([, text]) => text !== ''),
          ['Sentidos', monsterSensesText(monster, lookups)],
          ['Idiomas', monster.languages.description === '' ? '—' : monster.languages.description],
          ['VD', monsterChallengeText(monster)],
          ['Bonificador por competencia', formatSigned(monster.proficiencyBonus)],
        ]}
      />
      <Entries title="Rasgos" entries={monster.traits} />
      <Entries title="Acciones" entries={monster.actions} />
      <Entries title="Acciones adicionales" entries={monster.bonusActions} />
      <Entries title="Reacciones" entries={monster.reactions} />
      {monster.legendaryActions ? (
        <section class="statblock-section">
          <h2>Acciones legendarias</h2>
          <p>{monster.legendaryActions.description}</p>
          {monster.legendaryActions.actions.map((entry) => (
            <NamedText key={entry.name} name={entry.name} text={entry.description} />
          ))}
        </section>
      ) : null}
    </>
  );
}

export function MonsterDetail({ id }: { id: string }) {
  const { compendium } = useServices();
  return (
    <LoadedItem
      load={() => Promise.all([compendium.monster(id), compendium.lookups()] as const)}
      find={([monster]) => monster}
      deps={[id, compendium]}
    >
      {(monster, [, lookups]) => (
        <Sheet
          title={monster.name}
          subtitle={monsterTypeLine(monster, lookups)}
          trail={[categoryCrumb('monsters')]}
        >
          <CreatureImage monsterId={monster.id} large />
          <div class="statblock">
            <StatBlock monster={monster} lookups={lookups} />
          </div>
        </Sheet>
      )}
    </LoadedItem>
  );
}
