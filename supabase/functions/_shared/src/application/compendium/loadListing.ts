// Generated from src/application/compendium/loadListing.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CompendiumRepository } from './CompendiumRepository.ts';
import type { CategoryId } from './categories.ts';
import {
  backgroundListing,
  classListing,
  equipmentListing,
  featListing,
  type ListEntry,
  type Listing,
  magicItemListing,
  monsterListing,
  ruleListing,
  speciesListing,
  spellListing,
} from './listings.ts';

/** Loads what a category list needs, and nothing else, and builds the list from it. */
export async function loadListing(
  category: CategoryId,
  repository: CompendiumRepository,
): Promise<Listing<ListEntry>> {
  switch (category) {
    case 'spells':
      return spellListing(await repository.spells());
    case 'monsters':
      return monsterListing(await repository.monsters());
    case 'magic-items':
      return magicItemListing(await repository.magicItems());
    case 'equipment':
      return equipmentListing(await repository.equipment());
    case 'feats':
      return featListing(await repository.feats());
    case 'rules':
      return ruleListing(await repository.rules());
    case 'classes': {
      const [book, abilities] = await Promise.all([repository.classes(), repository.abilities()]);
      return classListing(book.classes, { abilities });
    }
    case 'species': {
      const [species, terms] = await Promise.all([repository.species(), repository.terms()]);
      return speciesListing(species, terms);
    }
    case 'backgrounds': {
      const [backgrounds, skills] = await Promise.all([
        repository.backgrounds(),
        repository.skills(),
      ]);
      return backgroundListing(backgrounds, { skills });
    }
  }
}
