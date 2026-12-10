import { useRoute } from 'preact-iso';
import { categoryBySlug, SECTION_SLUG } from '../../../application/compendium/categories';
import { NotFound } from '../NotFound';
import { BackgroundDetail, ClassDetail, FeatDetail, SpeciesDetail } from './CharacterDetails';
import { CompendiumList } from './CompendiumList';
import { EquipmentDetailPage, MagicItemDetail } from './ItemDetails';
import { MonsterDetail } from './MonsterDetail';
import { RuleDetail, SectionDetail } from './RuleDetails';
import { SpellDetail } from './SpellDetail';

type Params = { category: string; id: string };

const DETAILS = {
  spells: SpellDetail,
  monsters: MonsterDetail,
  'magic-items': MagicItemDetail,
  equipment: EquipmentDetailPage,
  classes: ClassDetail,
  species: SpeciesDetail,
  backgrounds: BackgroundDetail,
  feats: FeatDetail,
  rules: RuleDetail,
};

export function CompendiumCategoryPage() {
  const { category: slug } = useRoute().params as Pick<Params, 'category'>;
  const category = categoryBySlug(slug);
  return category ? <CompendiumList category={category} /> : <NotFound />;
}

export function CompendiumDetailPage() {
  const { category: slug, id } = useRoute().params as Params;
  if (slug === SECTION_SLUG) return <SectionDetail id={id} />;
  const category = categoryBySlug(slug);
  if (!category) return <NotFound />;
  const Detail = DETAILS[category.id];
  return <Detail id={id} />;
}
