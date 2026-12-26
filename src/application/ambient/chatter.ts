import type { TalkLine } from '../../domain/ambient/Town';
import type { Utterance } from '../board/table/speechBubbles';

/** All the table is told of them: face and what they say to the air. */
export type Neighbour = { id: string; portrait: string | null; lines: readonly string[] };

export type BoardTown = {
  people: readonly Neighbour[];
  talks: readonly (readonly TalkLine[])[];
};

export const QUIET_TOWN: BoardTown = { people: [], talks: [] };

/** Between lines of one talk, in ms. */
export const BEAT_MS = 5000;
/** A talk (at most four lines) and a silence. */
const ROUND_BEATS = 5;

/** Talks and lone lines alternate, each list cycling in order. */
function saidIn(round: number, { people, talks }: BoardTown): readonly TalkLine[] | undefined {
  const alone = people.flatMap(({ id, lines }) => lines.map((text) => [{ who: id, text }]));
  const [first, second] = round % 2 === 0 ? [talks, alone] : [alone, talks];
  const kind = first.length > 0 ? first : second;
  return kind[Math.floor(round / 2) % kind.length];
}

/** Depends only on the time, so the whole table hears the same with nothing sent. */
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
