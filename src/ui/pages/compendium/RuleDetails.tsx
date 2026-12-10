import { categoryCrumb } from '../../../application/compendium/categories';
import { nameOf } from '../../../application/compendium/format';
import {
  type RuleLink,
  sectionAncestors,
  sectionChildren,
  seeAlsoLinks,
} from '../../../application/compendium/rules';
import { useServices } from '../../services/ServicesProvider';
import { LoadedItem, Sheet } from './Detail';
import { EntryLink } from './parts';
import { RichText } from './RichText';

function LinkList({ title, id, links }: { title: string; id: string; links: readonly RuleLink[] }) {
  if (links.length === 0) return null;
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <ul class="link-list">
        {links.map((link) => (
          <li key={link.path}>
            <EntryLink path={link.path}>{link.name}</EntryLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function RuleDetail({ id }: { id: string }) {
  const { compendium } = useServices();
  return (
    <LoadedItem
      load={() => compendium.rules()}
      find={(book) => book.entries.find((entry) => entry.id === id)}
      deps={[id, compendium]}
    >
      {(entry, book) => (
        <Sheet
          title={entry.name}
          subtitle={entry.tag === null ? 'Glosario de reglas' : nameOf(book.entries, entry.tag)}
          trail={[categoryCrumb('rules')]}
        >
          <RichText text={entry.description} />
          <LinkList
            title="Véase también"
            id="rule-see-also"
            links={seeAlsoLinks(book, entry.seeAlso)}
          />
        </Sheet>
      )}
    </LoadedItem>
  );
}

export function SectionDetail({ id }: { id: string }) {
  const { compendium } = useServices();
  return (
    <LoadedItem
      load={() => compendium.rules()}
      find={(book) => book.sections.find((section) => section.id === id)}
      deps={[id, compendium]}
    >
      {(section, book) => (
        <Sheet
          title={section.name}
          subtitle={section.sidebar ? 'Recuadro del capítulo' : 'Capítulo de las reglas'}
          trail={[
            categoryCrumb('rules'),
            ...sectionAncestors(book.sections, section).map(({ name, path }) => ({
              label: name,
              path,
            })),
          ]}
        >
          <RichText text={section.description} />
          <LinkList
            title="En este apartado"
            id="section-children"
            links={sectionChildren(book.sections, section.id)}
          />
        </Sheet>
      )}
    </LoadedItem>
  );
}
