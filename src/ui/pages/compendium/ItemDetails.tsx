import type { EquipmentBook } from '../../../application/compendium/CompendiumRepository';
import { categoryCrumb, pathFor } from '../../../application/compendium/categories';
import {
  armorClassText,
  type EquipmentDetail,
  equipmentName,
  findEquipment,
  packLines,
  weaponDamageText,
  weaponRangeText,
  weaponTerms,
} from '../../../application/compendium/equipment';
import {
  ARMOR_CATEGORY_NAMES,
  attunementText,
  formatKilograms,
  formatMoney,
  joinNames,
  nameOf,
} from '../../../application/compendium/format';
import type { Money } from '../../../domain/rules/RuleProfile';
import { useServices } from '../../services/ServicesProvider';
import { LoadedItem, Sheet } from './Detail';
import { EntryLink, EquipmentImage, Facts, MagicItemImage } from './parts';
import { RichText } from './RichText';
import { useLoad } from './useLoad';

function EquipmentRefs({ ids }: { ids: readonly string[] }) {
  const { compendium } = useServices();
  const { state } = useLoad(() => compendium.equipment(), [compendium]);
  if (state.status !== 'ready') return <span>…</span>;
  const book = state.data;
  return (
    <>
      {ids.map((id, index) => (
        <span key={id}>
          {index > 0 ? ', ' : ''}
          <EntryLink path={pathFor('equipment', id)}>{equipmentName(book, id)}</EntryLink>
        </span>
      ))}
    </>
  );
}

export function MagicItemDetail({ id }: { id: string }) {
  const { compendium } = useServices();
  return (
    <LoadedItem
      load={() => compendium.magicItems()}
      find={(book) => book.items.find((item) => item.id === id)}
      deps={[id, compendium]}
    >
      {(item, book) => (
        <Sheet
          title={item.name}
          subtitle={`${nameOf(book.categories, item.category)}, ${nameOf(book.rarities, item.rarity).toLowerCase()}`}
          trail={[categoryCrumb('magic-items')]}
        >
          <MagicItemImage itemId={item.id} large />
          <Facts
            facts={[
              ['Sintonización', attunementText(item.attunement)],
              [
                'Tipo base',
                item.base === null ? null : (
                  <>
                    {item.base.description}
                    {item.base.itemIds.length > 0 ? (
                      <EquipmentRefs ids={item.base.itemIds} />
                    ) : null}
                  </>
                ),
              ],
            ]}
          />
          <RichText text={item.description} />
          {item.variants.length === 0 ? null : (
            <section aria-labelledby="item-variants">
              <h2 id="item-variants">Variantes</h2>
              <ul class="variants">
                {item.variants.map((variant) => (
                  <li key={variant.id}>
                    {variant.name}: {nameOf(book.rarities, variant.rarity).toLowerCase()}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </Sheet>
      )}
    </LoadedItem>
  );
}

function costFacts(
  cost: Money | null,
  weight: number | null,
  book: EquipmentBook,
): (readonly [string, string | null])[] {
  return [
    ['Coste', cost === null ? null : formatMoney(cost, book.currencies)],
    ['Peso', weight === null ? null : formatKilograms(weight)],
  ];
}

function EquipmentFacts({ detail, book }: { detail: EquipmentDetail; book: EquipmentBook }) {
  switch (detail.kind) {
    case 'weapon': {
      const weapon = detail.item;
      return (
        <>
          <Facts
            facts={[
              [
                'Categoría',
                `${weapon.category === 'martial' ? 'Arma marcial' : 'Arma sencilla'} ${weapon.ranged ? 'a distancia' : 'cuerpo a cuerpo'}`,
              ],
              ['Daño', weaponDamageText(weapon, book.damageTypes)],
              ...costFacts(weapon.cost, weapon.weight, book),
              ['Alcance', weapon.range === null ? null : weaponRangeText(weapon.range)],
              [
                'Alcance al lanzarla',
                weapon.thrownRange === null ? null : weaponRangeText(weapon.thrownRange),
              ],
              [
                'Munición',
                weapon.ammunition === null ? null : nameOf(book.items, weapon.ammunition),
              ],
            ]}
          />
          <section aria-labelledby="equipment-properties">
            <h2 id="equipment-properties">Propiedades y maestría</h2>
            <dl class="terms">
              {weaponTerms(weapon, book).map((term) => (
                <div key={term.id}>
                  <dt>{term.mastery ? `Maestría: ${term.name}` : term.name}</dt>
                  <dd>{term.description}</dd>
                </div>
              ))}
            </dl>
          </section>
        </>
      );
    }
    case 'armor': {
      const armor = detail.item;
      return (
        <Facts
          facts={[
            ['Categoría', ARMOR_CATEGORY_NAMES[armor.category]],
            [armor.category === 'shield' ? 'Bonificador a la CA' : 'CA', armorClassText(armor)],
            [
              'Fuerza necesaria',
              armor.strengthRequirement === null ? null : String(armor.strengthRequirement),
            ],
            ['Sigilo', armor.stealthDisadvantage ? 'Desventaja' : 'Sin penalización'],
            ...costFacts(armor.cost, armor.weight, book),
          ]}
        />
      );
    }
    case 'poison':
      return (
        <Facts
          facts={[
            ['Tipo', nameOf(book.poisonTypes, detail.item.type)],
            ['Coste por dosis', formatMoney(detail.item.cost, book.currencies)],
          ]}
        />
      );
    case 'gear':
      return (
        <Facts
          facts={[
            ['Categorías', joinNames(book.categories, detail.item.categories)],
            ...costFacts(detail.item.cost, detail.item.weight, book),
            [
              'Se vende en lotes de',
              detail.item.bundleSize > 1 ? String(detail.item.bundleSize) : null,
            ],
          ]}
        />
      );
  }
}

export function EquipmentDetailPage({ id }: { id: string }) {
  const { compendium } = useServices();
  return (
    <LoadedItem
      load={() => compendium.equipment()}
      find={(book) => findEquipment(book, id)}
      deps={[id, compendium]}
    >
      {(detail, book) => (
        <Sheet title={detail.item.name} trail={[categoryCrumb('equipment')]}>
          <EquipmentImage itemId={detail.item.id} large />
          <EquipmentFacts detail={detail} book={book} />
          {detail.kind === 'poison' ? <RichText text={detail.item.description} /> : null}
          {detail.kind === 'gear' && (detail.item.contents ?? []).length > 0 ? (
            <section aria-labelledby="equipment-contents">
              <h2 id="equipment-contents">Contenido</h2>
              <ul>
                {packLines(book, detail.item).map((line) => (
                  <li key={line.id}>
                    {line.quantity} ×{' '}
                    <EntryLink path={pathFor('equipment', line.id)}>{line.name}</EntryLink>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </Sheet>
      )}
    </LoadedItem>
  );
}
