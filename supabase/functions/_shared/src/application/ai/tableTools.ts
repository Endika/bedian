// Generated from src/application/ai/tableTools.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { MAX_LABEL_LENGTH } from '../../domain/board/GridMap.ts';
import { PEOPLE_PORTRAITS } from '../../domain/board/peoplePortraits.ts';
import { coordinate, type GmTool, id, ids, MAX_LIST_ITEMS, oneOf, text } from './toolSpec.ts';

export const TABLE_TOOLS: readonly GmTool[] = [
  {
    name: 'spawn_token',
    description:
      'Put on the board somebody who shows up in the story and has no token yet, in plain sight at the cell or as near as there is room. It answers with "tokenId", to act and speak with.',
    args: {
      side: oneOf(['neutral', 'foe'], 'Whether it is hostile to the party', true),
      label: text('The name shown on the board', MAX_LABEL_LENGTH),
      x: coordinate('column'),
      y: coordinate('row'),
      creature: text(
        'The creature of the rules it is made from, by its name in Spanish, such as "Bandido": always for a foe, and for anybody who may end up in a fight',
        MAX_LABEL_LENGTH,
        false,
      ),
      portrait: oneOf(
        PEOPLE_PORTRAITS.map(({ id }) => id),
        'The face of a person on the board: choose the closest one for anybody who is not a monster',
      ),
    },
  },
  {
    name: 'reveal',
    description: 'Show a hidden token to the players.',
    args: { tokenId: id('The hidden token to show') },
  },
  {
    name: 'start_combat',
    description:
      'Begin combat and roll initiative for the tokens that take part. With a combat running, the tokens are added to it and roll their own initiative.',
    args: {
      tokenIds: ids('The fighters', MAX_LIST_ITEMS),
      surprised: ids('Those of the fighters that are surprised', MAX_LIST_ITEMS, false),
    },
  },
  {
    name: 'end_combat',
    description:
      'End the combat that is running. It ends by itself when one side has nobody standing; call it as soon as the fight is over in any other way: a truce, a ransom, a side that leaves or is let go.',
    args: {},
  },
  {
    name: 'go_to_place',
    description:
      'Take the party to another place of the dossier: the table plays on that place from the next turn and the party tokens come along: they arrive at the entrance of a place they have not been to, and into one they know by the side they come from. If the place has no map, the table is asked for one and the party arrives when it is there. Move no tokens in the same turn after it.',
    args: {
      placeId: id('The id of the place in the dossier'),
      companionIds: ids(
        'The tokens of the people of the story, not of the party, who travel with it',
        MAX_LIST_ITEMS,
        false,
      ),
      leaveBy: oneOf(
        ['north', 'south', 'east', 'west', 'inside'],
        'The side of this map they leave by, north being the top, as the players, the dossier or the story say, or the likeliest one: the party walks there first, and comes back by it. "inside" only for a stair, a hatch or a door in the middle',
        true,
      ),
    },
  },
];
