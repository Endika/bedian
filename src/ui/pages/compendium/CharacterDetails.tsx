import type { EquipmentBook } from '../../../application/compendium/CompendiumRepository';
import { categoryCrumb, pathFor } from '../../../application/compendium/categories';
import {
  packageTexts,
  referenceName,
  toolProficiencyText,
  weaponProficiencyText,
} from '../../../application/compendium/classInfo';
import { buildClassTable } from '../../../application/compendium/classTable';
import {
  ARMOR_CATEGORY_NAMES,
  FEAT_SUBTITLES,
  formatMetres,
  joinNames,
  nameOf,
  prerequisiteText,
  primaryAbilitiesText,
} from '../../../application/compendium/format';
import { SPELLCASTING_CLASSES } from '../../../application/compendium/spellcastingClasses';
import { andList, orList } from '../../../application/shared/lists';
import type { ClassFeature, EquipmentPackage } from '../../../domain/rules/RuleProfile';
import { useServices } from '../../services/ServicesProvider';
import { LoadedItem, Sheet, SpellRefs } from './Detail';
import { EntryLink, Facts } from './parts';
import { RichText } from './RichText';

function FeatureList({ features, level }: { features: readonly ClassFeature[]; level: 3 | 4 }) {
  const Heading = level === 3 ? 'h3' : 'h4';
  return (
    <>
      {features.map((feature) => (
        <section key={feature.id} class="feature">
          <Heading>{feature.name}</Heading>
          <p class="feature-level">Nivel {feature.levels.join(', ')}</p>
          <RichText text={feature.description} />
          {feature.choices.map((choice) =>
            choice.kind === 'options' ? (
              <dl class="terms" key={choice.id}>
                {choice.options.map((option) => (
                  <div key={option.id}>
                    <dt>{option.name}</dt>
                    <dd>{option.description}</dd>
                  </div>
                ))}
              </dl>
            ) : null,
          )}
        </section>
      ))}
    </>
  );
}

function equipmentFact(packages: readonly EquipmentPackage[], book: EquipmentBook) {
  return packages.length === 0 ? null : <PackageList packages={packages} book={book} />;
}

function PackageList({
  packages,
  book,
}: {
  packages: readonly EquipmentPackage[];
  book: EquipmentBook;
}) {
  const options = packageTexts(packages, book);
  return (
    <>
      <span>Elige {orList(options.map((option) => option.letter))}</span>
      <ul class="packages">
        {options.map((option) => (
          <li key={option.letter}>
            <strong>{option.letter}:</strong> {option.text}
          </li>
        ))}
      </ul>
    </>
  );
}

export function ClassDetail({ id }: { id: string }) {
  const { compendium } = useServices();
  return (
    <LoadedItem
      load={() =>
        Promise.all([
          compendium.classes(),
          compendium.abilities(),
          compendium.skills(),
          compendium.equipment(),
        ] as const)
      }
      find={([book]) => book.classes.find((candidate) => candidate.id === id)}
      deps={[id, compendium]}
    >
      {(characterClass, [book, abilities, skills, equipment]) => {
        const table = buildClassTable(characterClass, book.proficiencyBonusByLevel);
        const { skillChoices, spellcasting } = characterClass;
        return (
          <Sheet
            title={characterClass.name.masculine}
            subtitle={`Dado de golpe d${characterClass.hitDie}`}
            trail={[categoryCrumb('classes')]}
          >
            <Facts
              facts={[
                ['Característica principal', primaryAbilitiesText(characterClass, abilities)],
                ['Salvaciones', joinNames(abilities, characterClass.savingThrows, andList)],
                [
                  'Habilidades',
                  `Elige ${skillChoices.count} entre ${joinNames(skills, skillChoices.options)}`,
                ],
                [
                  'Armaduras',
                  characterClass.armorProficiencies.length === 0
                    ? 'Ninguna'
                    : characterClass.armorProficiencies
                        .map((category) => ARMOR_CATEGORY_NAMES[category].toLowerCase())
                        .join(', '),
                ],
                ['Armas', weaponProficiencyText(characterClass.weaponProficiencies, equipment)],
                ['Herramientas', toolProficiencyText(characterClass.toolProficiencies, equipment)],
                [
                  'Aptitud mágica',
                  spellcasting === null ? null : nameOf(abilities, spellcasting.ability),
                ],
                [
                  'Espacios de conjuro',
                  spellcasting?.recoversOnShortRest
                    ? 'Se recuperan con un descanso corto o largo'
                    : null,
                ],
                [
                  'Equipo',
                  <PackageList packages={characterClass.startingEquipment} book={equipment} />,
                ],
              ]}
            />
            <section aria-labelledby="class-table">
              <h2 id="class-table">Tabla de la clase</h2>
              {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a table that scrolls sideways must be reachable by keyboard */}
              <section class="table-scroll" aria-labelledby="class-table" tabIndex={0}>
                <table class="class-table">
                  <thead>
                    <tr>
                      {table.columns.map((column) => (
                        <th key={column.id} scope="col">
                          {column.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {table.rows.map((row) => (
                      <tr key={row.level}>
                        {row.cells.map((cell, index) =>
                          index === 0 ? (
                            <th key={cell.columnId} scope="row">
                              {cell.value}
                            </th>
                          ) : (
                            <td key={cell.columnId}>{cell.value}</td>
                          ),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            </section>
            <section aria-labelledby="class-features">
              <h2 id="class-features">Rasgos de clase</h2>
              <FeatureList features={characterClass.features} level={3} />
            </section>
            <section aria-labelledby="class-subclasses">
              <h2 id="class-subclasses">Subclases</h2>
              {characterClass.subclasses.map((subclass) => (
                <section key={subclass.id} class="subclass">
                  <h3>{subclass.name.masculine}</h3>
                  {subclass.alwaysPreparedSpells.map((group) => (
                    <p key={`${group.level}-${group.optionId}`}>
                      Conjuros siempre preparados desde el nivel {group.level}:{' '}
                      <SpellRefs ids={group.spellIds} />
                    </p>
                  ))}
                  <FeatureList features={subclass.features} level={4} />
                </section>
              ))}
            </section>
          </Sheet>
        );
      }}
    </LoadedItem>
  );
}

export function SpeciesDetail({ id }: { id: string }) {
  const { compendium } = useServices();
  return (
    <LoadedItem
      load={() => Promise.all([compendium.species(), compendium.terms()] as const)}
      find={([species]) => species.find((candidate) => candidate.id === id)}
      deps={[id, compendium]}
    >
      {(species, [, terms]) => (
        <Sheet
          title={species.name}
          subtitle={`${joinNames(terms.creatureSizes, species.sizes, orList)} · Velocidad ${formatMetres(species.speed)}`}
          trail={[categoryCrumb('species')]}
        >
          {species.spells.length === 0 ? null : (
            <p>
              Conjuros: <SpellRefs ids={species.spells.map((spell) => spell.spellId)} />
            </p>
          )}
          <section aria-labelledby="species-traits">
            <h2 id="species-traits">Rasgos</h2>
            {species.traits.map((trait) => (
              <section key={trait.id} class="feature">
                <h3>{trait.name}</h3>
                <RichText text={trait.description} />
              </section>
            ))}
          </section>
          {species.choices.map((choice) =>
            choice.kind === 'lineage' ? (
              <section key={choice.id} aria-labelledby={`choice-${choice.id}`}>
                <h2 id={`choice-${choice.id}`}>{choice.name}</h2>
                {choice.options.map((option) => (
                  <section key={option.id} class="feature">
                    <h3>{option.name}</h3>
                    <RichText text={option.description} />
                    {option.spells.length === 0 ? null : (
                      <p>
                        Conjuros: <SpellRefs ids={option.spells.map((spell) => spell.spellId)} />
                      </p>
                    )}
                  </section>
                ))}
              </section>
            ) : null,
          )}
        </Sheet>
      )}
    </LoadedItem>
  );
}

export function BackgroundDetail({ id }: { id: string }) {
  const { compendium } = useServices();
  return (
    <LoadedItem
      load={() =>
        Promise.all([
          compendium.backgrounds(),
          compendium.feats(),
          compendium.equipment(),
          compendium.abilities(),
          compendium.skills(),
        ] as const)
      }
      find={([backgrounds]) => backgrounds.find((candidate) => candidate.id === id)}
      deps={[id, compendium]}
    >
      {(background, [, feats, equipment, abilities, skills]) => (
        <Sheet title={background.name} trail={[categoryCrumb('backgrounds')]}>
          <Facts
            facts={[
              ['Características', joinNames(abilities, background.abilityOptions)],
              [
                'Dote de origen',
                <EntryLink path={pathFor('feats', background.originFeat)}>
                  {nameOf(feats, background.originFeat)}
                  {background.originFeatOption === null
                    ? ''
                    : ` (${nameOf(SPELLCASTING_CLASSES, background.originFeatOption)})`}
                </EntryLink>,
              ],
              ['Habilidades', joinNames(skills, background.skillProficiencies, andList)],
              ['Herramienta', referenceName(background.toolProficiency, equipment)],
              ['Equipo', equipmentFact(background.equipment, equipment)],
            ]}
          />
        </Sheet>
      )}
    </LoadedItem>
  );
}

export function FeatDetail({ id }: { id: string }) {
  const { compendium } = useServices();
  return (
    <LoadedItem
      load={() => Promise.all([compendium.feats(), compendium.abilities()] as const)}
      find={([feats]) => feats.find((candidate) => candidate.id === id)}
      deps={[id, compendium]}
    >
      {(feat, [, abilities]) => (
        <Sheet
          title={feat.name}
          subtitle={FEAT_SUBTITLES[feat.category]}
          trail={[categoryCrumb('feats')]}
        >
          <Facts
            facts={[
              ['Requisito', prerequisiteText(feat.prerequisite, abilities)],
              ['Repetible', feat.repeatable ? 'Sí' : null],
            ]}
          />
          <RichText text={feat.description} />
        </Sheet>
      )}
    </LoadedItem>
  );
}
