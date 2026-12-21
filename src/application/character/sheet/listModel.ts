import { defaultPortraitOf } from '../../../domain/character/defaultPortrait';
import type { RuleProfile } from '../../../domain/rules/RuleProfile';
import type { CharacterListing } from '../CharacterRepository';
import { identityOf } from './identity';

export interface ListRow {
  readonly id: string;
  readonly name: string;
  readonly line: string;
  readonly level: number;
  readonly updated: string;
  readonly portraitAssetId: string | null;
  /** The stock portrait of the character, for when it has none of its own. */
  readonly defaultPortrait: string | null;
}

export interface ListModel {
  readonly rows: readonly ListRow[];
  /** The records that cannot be read any more, numbered so that each can be told apart. */
  readonly unreadable: readonly { readonly id: string; readonly label: string }[];
}

const DATE = new Intl.DateTimeFormat('es', { dateStyle: 'long' });

export const formatUpdated = (iso: string): string => DATE.format(new Date(iso));

export function listModel(listing: CharacterListing, profile: RuleProfile): ListModel {
  return {
    rows: listing.characters.map((summary) => {
      const { level, line } = identityOf(
        {
          classes: summary.classes,
          speciesId: summary.speciesId,
          backgroundId: summary.backgroundId,
          gender: summary.grammaticalGender,
        },
        profile,
      );
      return {
        id: summary.id,
        name: summary.name,
        line,
        level,
        updated: formatUpdated(summary.updatedAt),
        portraitAssetId: summary.portraitAssetId,
        defaultPortrait: defaultPortraitOf(summary),
      };
    }),
    unreadable: listing.unreadableIds.map((id, index) => ({
      id,
      label: `Pergamino ilegible ${index + 1}`,
    })),
  };
}
