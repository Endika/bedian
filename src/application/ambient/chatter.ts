import type { TalkLine } from '../../domain/ambient/Town';
import type { Utterance } from '../board/table/speechBubbles';

/** What anybody at the table is told of somebody of a place: their face and what they say to the air. */
export type Neighbour = { id: string; portrait: string | null; lines: readonly string[] };

/** The people of the places who are in sight on a board, and the talks among them. */
export type BoardTown = {
  people: readonly Neighbour[];
  talks: readonly (readonly TalkLine[])[];
};

export const QUIET_TOWN: BoardTown = { people: [], talks: [] };

/** How long after a line the next one of the same talk is said. */
export const BEAT_MS = 5000;
/** The beats of a round: a talk, which is four lines at most, and a silence. */
const ROUND_BEATS = 5;

/** What is said in each round: a talk, then somebody by themselves, and so on, each list in its order and over again. */
function saidIn(round: number, { people, talks }: BoardTown): readonly TalkLine[] | undefined {
  const alone = people.flatMap(({ id, lines }) => lines.map((text) => [{ who: id, text }]));
  const [first, second] = round % 2 === 0 ? [talks, alone] : [alone, talks];
  const kind = first.length > 0 ? first : second;
  return kind[Math.floor(round / 2) % kind.length];
}

/**
 * What the people of a place say at a moment, or null when nobody speaks. It depends only on the time, so everybody at
 * the table hears the same without anything being sent.
 */
export function chatterAt(
  now: number,
  town: BoardTown,
  tokens: readonly { id: string; ambientScript: string | null }[],
): Utterance | null {
  const beat = Math.floor(now / BEAT_MS);
  const said = saidIn(Math.floor(beat / ROUND_BEATS), town)?.[beat % ROUND_BEATS];
  const token = said && tokens.find(({ ambientScript }) => ambientScript === said.who);
  return token ? { key: `town:${beat}`, speaker: { token: token.id }, text: said.text } : null;
}

/** The tokens with the faces of the people they stand for. */
export function withFaces<
  Token extends { ambientScript: string | null; defaultPortrait: string | null },
>(tokens: readonly Token[], { people }: BoardTown): Token[] {
  const faces = new Map<string | null, string | null>(
    people.map(({ id, portrait }) => [id, portrait]),
  );
  return tokens.map((token) => {
    const portrait = faces.get(token.ambientScript);
    return portrait ? { ...token, defaultPortrait: portrait } : token;
  });
}
