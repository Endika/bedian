import { expect, test } from 'vitest';
import type { CharacterRuling } from '../../../src/application/campaign/HomebrewRulings';
import { loadHomebrewReview } from '../../../src/application/campaign/homebrewReview';
import type { Services } from '../../../src/application/services';
import type { GmMode } from '../../../src/domain/campaign/tableSettings';
import type { HomebrewItem } from '../../../src/domain/character/Homebrew';
import { homebrewContent } from '../../../src/domain/mechanics/homebrewAtTable';
import { classLevels } from '../../domain/character/characterFixtures';
import { fighterCharacter } from '../../domain/character/creationFixtures';
import { homebrew } from '../../domain/character/homebrewFixtures';
import { sharedProfile } from '../../fakes/fakeProfiles';

const profile = await sharedProfile();
const plain = homebrew({ id: 'plain', name: 'Cimitarra' });
const strong = homebrew({
  id: 'strong',
  name: 'Mazo del trueno',
  effects: [{ kind: 'attack', bonus: 9 }],
});
const local = homebrew({
  id: 'local',
  name: 'Llave de la cripta',
  origin: { kind: 'campaign', campaignId: 'c1', campaignName: 'La cripta' },
});
const ruling = (over: Partial<CharacterRuling> = {}): CharacterRuling => ({
  characterId: 'kaela',
  itemId: 'strong',
  content: homebrewContent(strong),
  verdict: 'accepted',
  ...over,
});

const NAMES: Readonly<Record<string, string>> = { kaela: 'Kaela', brom: 'Brom', lost: 'Perdida' };

function load({
  sheets = { kaela: [plain, strong, local] } as Record<
    string,
    readonly HomebrewItem[] | undefined | null
  >,
  rulings = [] as readonly CharacterRuling[],
  gmMode = 'humano' as GmMode,
  failing = '',
  classes = fighterCharacter().classes,
} = {}) {
  const answer = <T>(name: string, value: T) =>
    Promise.resolve(name === failing ? { ok: false, error: name } : { ok: true, value });
  return loadHomebrewReview(
    {
      campaigns: { getSettings: () => answer('settings', { gmMode }) },
      seats: {
        list: () =>
          answer(
            'seats',
            Object.keys(sheets).map((id) => ({ characters: [{ id, name: NAMES[id] }] })),
          ),
      },
      homebrew: { list: () => answer('rulings', rulings) },
      profiles: { load: async () => profile },
      characters: {
        getInParty: async (id: string) => {
          const items = sheets[id];
          if (id === 'lost') return { ok: false, error: 'invalid' };
          if (items === null) return { ok: true, value: null };
          const character = fighterCharacter({
            id,
            classes,
            ...(items ? { homebrew: items } : {}),
          });
          return { ok: true, value: { character } };
        },
      },
    } as unknown as Services,
    'c1',
  );
}

test('has what does not fit the rules and what was made here, each with its reason, and nothing else', async () => {
  const { items, unread } = await load();
  expect(unread).toStrictEqual([]);
  expect(items.map(({ card, ...rest }) => ({ ...rest, name: card.name }))).toStrictEqual([
    {
      characterId: 'kaela',
      characterName: 'Kaela',
      name: 'Mazo del trueno',
      content: homebrewContent(strong),
      reason: 'Supera lo que las reglas dan a un personaje de su nivel.',
      verdict: null,
    },
    {
      characterId: 'kaela',
      characterName: 'Kaela',
      name: 'Llave de la cripta',
      content: homebrewContent(local),
      reason: 'Se ha creado para esta campaña.',
      verdict: null,
    },
  ]);
});

test('measures an item by all the levels of its character', async () => {
  const fair = { ...strong, effects: [{ kind: 'attack', bonus: 3 }] } as HomebrewItem;
  const at = async (...levels: [string, number][]) =>
    (
      await load({
        sheets: { kaela: [fair] },
        classes: levels.map(([classId, level]) => classLevels(classId, level)),
      })
    ).items.length;
  expect(await at(['fighter', 6])).toBe(1);
  expect(await at(['fighter', 6], ['rogue', 5])).toBe(0);
});

test('says what was decided on the item of that character and of no other', async () => {
  const verdictOf = async (rulings: readonly CharacterRuling[]) =>
    (await load({ sheets: { kaela: [strong] }, rulings })).items[0]?.verdict;
  expect(await verdictOf([ruling()])).toBe('accepted');
  expect(await verdictOf([ruling({ verdict: 'plain' })])).toBe('plain');
  expect(await verdictOf([ruling({ characterId: 'brom' })])).toBeNull();
});

test('goes through every character, and names those whose sheet cannot be read', async () => {
  const review = await load({ sheets: { lost: [], kaela: null, brom: [strong] } });
  expect(review.unread).toStrictEqual(['Perdida', 'Kaela']);
  expect(review.items.map(({ characterName }) => characterName)).toStrictEqual(['Brom']);
});

test('has nothing for a character with no homebrew items', async () => {
  expect(await load({ sheets: { kaela: undefined } })).toStrictEqual({ items: [], unread: [] });
});

test('has nothing when the game master is the AI, as the rules decide', async () => {
  expect(await load({ gmMode: 'ia' })).toStrictEqual({ items: [], unread: [] });
});

test.each(['settings', 'seats', 'rulings'])('fails when the %s cannot be read', async (failing) => {
  await expect(load({ failing })).rejects.toThrow(failing);
});
