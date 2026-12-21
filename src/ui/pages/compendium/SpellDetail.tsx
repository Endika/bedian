import { categoryCrumb } from '../../../application/compendium/categories';
import {
  joinNames,
  nameOf,
  spellCastingTime,
  spellComponents,
  spellHigherLevelLabel,
  spellSubtitle,
} from '../../../application/compendium/format';
import { useServices } from '../../services/ServicesProvider';
import { LoadedItem, Sheet } from './Detail';
import { Facts, SpellImage } from './parts';
import { RichText } from './RichText';

export function SpellDetail({ id }: { id: string }) {
  const { compendium } = useServices();
  return (
    <LoadedItem
      load={() => compendium.spells()}
      find={(book) => book.spells.find((spell) => spell.id === id)}
      deps={[id, compendium]}
    >
      {(spell, book) => (
        <Sheet
          title={spell.name}
          subtitle={spellSubtitle(spell, nameOf(book.schools, spell.school))}
          trail={[categoryCrumb('spells')]}
        >
          <SpellImage spellId={spell.id} large />
          <Facts
            facts={[
              ['Tiempo de lanzamiento', spellCastingTime(spell)],
              ['Alcance', spell.range],
              ['Componentes', spellComponents(spell.components)],
              ['Duración', spell.duration],
              ['Clases', joinNames(book.classes, spell.classes)],
            ]}
          />
          <RichText text={spell.description} />
          {spell.higherLevel === null ? null : (
            <section aria-labelledby="spell-higher">
              <h2 id="spell-higher">{spellHigherLevelLabel(spell)}</h2>
              <RichText text={spell.higherLevel} />
            </section>
          )}
        </Sheet>
      )}
    </LoadedItem>
  );
}
