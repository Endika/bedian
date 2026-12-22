import {
  type HomebrewVerdict,
  homebrewContent,
  homebrewStanding,
} from '../../domain/mechanics/homebrewAtTable';
import { standardMechanics } from '../../domain/mechanics/MechanicsRegistry';
import { type HomebrewCard, homebrewCards } from '../character/sheet/homebrew';
import type { Services } from '../services';
import type { SeatCharacter } from './CampaignSeats';
import type { CharacterRuling } from './HomebrewRulings';

export type ReviewedItem = {
  readonly characterId: string;
  readonly characterName: string;
  readonly card: HomebrewCard;
  /** What the decision is about, as it was read. */
  readonly content: string;
  /** Why it needs a decision. */
  readonly reason: string;
  /** Null while it waits for one. */
  readonly verdict: HomebrewVerdict | null;
};

export type HomebrewReview = {
  readonly items: readonly ReviewedItem[];
  /** The characters whose sheet could not be read, so their items are not here. */
  readonly unread: readonly string[];
};

const TOO_STRONG = 'Supera lo que las reglas dan a un personaje de su nivel.';
const MADE_HERE = 'Se ha creado para esta campaña.';

// Stryker disable next-line ArrayDeclaration: equivalent, a text is the decision on no item
const UNDECIDED: readonly CharacterRuling[] = [];

const NOTHING: HomebrewReview = { items: [], unread: [] };

type Sources = Pick<Services, 'campaigns' | 'seats' | 'characters' | 'profiles' | 'homebrew'>;

function readValue<T>(result: { ok: true; value: T } | { ok: false; error: string }): T {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

/** The homebrew items of a table that need its game master, decided or not. With the AI as game master there are none: the rules decide. */
export async function loadHomebrewReview(
  { campaigns, seats, characters, profiles, homebrew }: Sources,
  campaignId: string,
): Promise<HomebrewReview> {
  const [settings, seated, rulings, profile] = await Promise.all([
    campaigns.getSettings(campaignId).then(readValue),
    seats.list(campaignId).then(readValue),
    homebrew.list(campaignId).then(readValue),
    profiles.load(),
  ]);
  if (settings.gmMode === 'ia') return NOTHING;
  const policy = standardMechanics.forProfile(profile).homebrew;

  const reviewOf = async ({ id, name }: SeatCharacter): Promise<HomebrewReview> => {
    const read = await characters.getInParty(id);
    if (!read.ok || read.value === null) return { items: [], unread: [name] };
    const { character } = read.value;
    const level = character.classes.reduce((sum, one) => sum + one.level, 0);
    const own = rulings.filter(({ characterId }) => characterId === id);
    const cards = homebrewCards(character, profile);
    return {
      unread: [],
      items: (character.homebrew ?? []).flatMap((item, index): ReviewedItem[] => {
        const standing = (decisions: readonly CharacterRuling[]) =>
          homebrewStanding(item, level, { campaignId, humanGm: true, rulings: decisions }, policy);
        if (standing(UNDECIDED) === 'counts') return [];
        const now = standing(own);
        const { total, allowance } = policy.measure(item, level);
        return [
          {
            characterId: id,
            characterName: name,
            card: cards[index] as HomebrewCard,
            content: homebrewContent(item),
            reason: total > allowance ? TOO_STRONG : MADE_HERE,
            verdict: now === 'waiting' ? null : now === 'counts' ? 'accepted' : 'plain',
          },
        ];
      }),
    };
  };
  const reviews = await Promise.all(seated.flatMap((seat) => seat.characters).map(reviewOf));
  return {
    items: reviews.flatMap(({ items }) => items),
    unread: reviews.flatMap(({ unread }) => unread),
  };
}
