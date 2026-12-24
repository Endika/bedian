import { useState } from 'preact/hooks';
import { equipmentBookOf } from '../../../application/character/wizard/books';
import { catalogueOf, classOf } from '../../../application/character/wizard/catalogue';
import {
  budgetOf,
  bundlePrice,
  categoryPicks,
  chosenPackages,
  coinsOf,
  coinsText,
  packagesOf,
  remainingOf,
} from '../../../application/character/wizard/equipment';
import { backgroundOf } from '../../../application/character/wizard/origin';
import { packageTexts } from '../../../application/compendium/classInfo';
import { formatMoney, nameOf } from '../../../application/compendium/format';
import { byLabel, compareNames } from '../../../application/compendium/normalize';
import type { EquipmentPackage, Item, Money } from '../../../domain/rules/RuleProfile';
import { EquipmentImage } from '../compendium/parts';
import { ChoiceGroup, Notice, SelectField } from './controls';
import type { StepProps } from './stepProps';

const PAGE = 24;

function packageOptions(packages: readonly EquipmentPackage[], profile: StepProps['profile']) {
  return packageTexts(packages, equipmentBookOf(profile)).map(({ letter, text }, index) => ({
    id: (packages[index] as EquipmentPackage).id,
    label: `Opción ${letter}`,
    detail: text,
  }));
}

function Shop({ profile, draft, dispatch }: StepProps) {
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const klass = classOf(profile, draft.classId);
  const packages = packagesOf(
    chosenPackages(draft, klass, backgroundOf(profile, draft.backgroundId)),
  );
  const remaining = remainingOf(draft, packages, profile);
  const catalogue = catalogueOf(profile)
    .filter((item): item is Item & { readonly cost: Money } => item.cost !== null)
    .sort(compareNames);
  const needle = search.trim().toLowerCase();
  const matches = catalogue.filter(
    (item) =>
      (category === '' || item.categories.includes(category)) &&
      item.name.toLowerCase().includes(needle),
  );
  const categories = profile.itemCategories.filter(({ id }) =>
    catalogue.some(({ categories: own }) => own.includes(id)),
  );
  return (
    <section class="wz-detail" aria-labelledby="shop-heading">
      <h3 id="shop-heading">Compras</h3>
      <p class="wz-budget">
        Monedas que te quedan:{' '}
        {coinsText(coinsOf(Math.max(remaining, 0), packages, profile), profile.currencies)}
      </p>
      {draft.purchases.length === 0 ? (
        <p class="wz-hint">Aún no has comprado nada.</p>
      ) : (
        <ul class="wz-purchases" aria-label="Tus compras">
          {draft.purchases.map(({ itemId, quantity }) => (
            <li key={itemId}>
              <span class="wz-shop-name">
                <EquipmentImage itemId={itemId} />
                <span>
                  {nameOf(catalogue, itemId)} ×{quantity}
                </span>
              </span>
              <button
                type="button"
                class="button button-quiet"
                aria-label={`Devolver ${nameOf(catalogue, itemId)}`}
                onClick={() => dispatch({ type: 'return', itemId })}
              >
                Devolver
              </button>
            </li>
          ))}
        </ul>
      )}
      <div class="wz-filters">
        <div class="wz-field">
          <label for="shop-search">Buscar objeto</label>
          <input
            id="shop-search"
            type="search"
            value={search}
            onInput={(event) => setSearch(event.currentTarget.value)}
          />
        </div>
        <SelectField
          id="shop-category"
          label="Categoría"
          value={category === '' ? null : category}
          empty="Todas"
          options={byLabel(categories.map(({ id, name }) => ({ id, label: name })))}
          onChange={(id) => setCategory(id ?? '')}
        />
      </div>
      <p class="wz-hint">
        {matches.length === 0
          ? 'Nada con ese nombre en el mercado.'
          : `Mostrando ${Math.min(matches.length, PAGE)} de ${matches.length}.`}
      </p>
      <ul class="wz-shop">
        {matches.slice(0, PAGE).map((item) => {
          const price = bundlePrice(item, profile) as number;
          return (
            <li key={item.id}>
              <span class="wz-shop-name">
                <EquipmentImage itemId={item.id} />
                <span>
                  {item.name}
                  {item.bundleSize > 1 ? ` (${item.bundleSize})` : ''}
                </span>
              </span>
              <span class="wz-shop-price">{formatMoney(item.cost, profile.currencies)}</span>
              <button
                type="button"
                class="button button-quiet"
                aria-label={`Comprar ${item.name}`}
                disabled={price > remaining}
                onClick={() => dispatch({ type: 'buy', itemId: item.id })}
              >
                Comprar
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function EquipmentStep(props: StepProps) {
  const { profile, draft, dispatch } = props;
  const klass = classOf(profile, draft.classId);
  const background = backgroundOf(profile, draft.backgroundId);
  if (klass === null || background === null) {
    return <Notice>Elige una clase y un trasfondo para ver tus paquetes de equipo.</Notice>;
  }
  const packages = packagesOf(chosenPackages(draft, klass, background));
  const picks = categoryPicks(packages, profile);
  return (
    <>
      <ChoiceGroup
        legend="Equipo de tu clase"
        name="class-package"
        hint="Elige uno de los paquetes de tu clase: objetos o monedas para comprarlos tú."
        value={draft.classPackageId}
        options={packageOptions(klass.startingEquipment, profile)}
        onChange={(id) => dispatch({ type: 'set-package', which: 'class', id })}
      />
      <ChoiceGroup
        legend="Equipo de tu trasfondo"
        name="background-package"
        hint="Y uno de los de tu trasfondo."
        value={draft.backgroundPackageId}
        options={packageOptions(background.equipment, profile)}
        onChange={(id) => dispatch({ type: 'set-package', which: 'background', id })}
      />
      {picks.map(({ categoryId, options }) => (
        <SelectField
          key={categoryId}
          id={`category-${categoryId}`}
          label={`Tu elección de «${nameOf(profile.itemCategories, categoryId)}»`}
          value={
            Object.hasOwn(draft.categoryItems, categoryId)
              ? (draft.categoryItems[categoryId] as string)
              : null
          }
          empty="Elige un objeto"
          required
          options={byLabel(options.map(({ id, name }) => ({ id, label: name })))}
          onChange={(itemId) =>
            itemId !== null && dispatch({ type: 'set-category-item', categoryId, itemId })
          }
        />
      ))}
      {budgetOf(packages, profile) > 0 ? <Shop {...props} /> : null}
    </>
  );
}
