import { describe, expect, test } from 'vitest';
import { GM_INSTRUCTIONS } from '../../../src/application/ai/gmInstructions';

describe('the instructions of the game master about the board', () => {
  const lines = GM_INSTRUCTIONS.split('\n');
  const rule = (start: string) => lines.filter((line) => line.startsWith(start));

  test('make the board match the story, with a refusal narrated as not getting there', () => {
    expect(rule('- The board must match the story.')).toStrictEqual([
      '- The board must match the story. Before you narrate that someone goes somewhere or stands next to something, call move_token for that token ("near" with the id of a token to stand beside it); if the call is refused, narrate that they do not get there.',
    ]);
  });

  test('move the token of a player who says in character that it moves', () => {
    expect(rule('- When a player says in character')).toStrictEqual([
      '- When a player says in character that their character moves somewhere ("me acerco al sarcófago"), move that token for them with move_token before you narrate it.',
    ]);
  });

  test('allow arriving at another place of the dossier only after go_to_place', () => {
    expect(rule('- Never narrate the party arriving')).toStrictEqual([
      '- Never narrate the party arriving at another place of the dossier without calling go_to_place first; if it is refused, narrate that they stay where they are.',
    ]);
  });

  test('let a hostile creature that knows of the party act on its own in the game master turn', () => {
    expect(rule('- A hostile creature the party can see')).toStrictEqual([
      '- A hostile creature the party can see, or that has seen or heard the party, never waits for the players to act: in your turn it acts on its own, as it would. It comes closer with move_token, threatens, attacks, calls for help, sets an ambush or flees; tell what it does and ask for the rolls it needs with request_roll.',
    ]);
  });
});
