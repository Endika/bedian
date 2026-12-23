// Generated from src/server/board/noticing.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, looksForParty, toMapToken } from '../../domain/board/BoardToken.ts';
import type { Cell } from '../../domain/board/edges.ts';
import type { Zone } from '../../domain/board/GridMap.ts';
import { hidingZones } from '../../domain/board/secrets/hidingCreatures.ts';
import { noticeAlong, type ZoneNotice } from '../../domain/board/secrets/noticeAlong.ts';
import type { PerceptionPolicy } from '../../domain/mechanics/PerceptionPolicy.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import { betterMarks } from './betterMarks.ts';
import type { BoardStore, LoadedBoard, SkillBonusSource, StoredMark, ZoneMark } from './ports.ts';

/** What a token of the party notices as it walks, and where its skills come from. */
export type NoticeDeps = {
  /** How a rule profile turns senses into what a creature notices, or null for a profile this server does not know. */
  perceptionFor(profileId: string): PerceptionPolicy | null;
  skills: SkillBonusSource;
};

/** What is known of a token before it looks: its skills and the marks of the board, or null when they cannot be read. */
export const readSenses = (
  store: Pick<BoardStore, 'marksOf'>,
  skills: SkillBonusSource,
  board: LoadedBoard,
  token: BoardToken,
): Promise<[ReadonlyMap<string, number>, StoredMark[]] | null> =>
  Promise.all([skills.of(board.profileId, token), store.marksOf(board.id)]).catch(() => null);

/** What `token` makes of the zones of the map and of `hiders` along the cells of `path`, the first of them where it stands. */
export const lookAlong = (
  board: LoadedBoard,
  token: BoardToken,
  path: readonly Cell[],
  hiders: readonly Zone[],
  skillBonuses: ReadonlyMap<string, number>,
  rules: Parameters<typeof noticeAlong>[3],
): ZoneNotice[] =>
  noticeAlong(
    { ...board.map, tokens: board.tokens.map(toMapToken), zones: [...board.map.zones, ...hiders] },
    path,
    {
      size: token.size,
      senses: { darkvisionFeet: token.darkvisionFeet },
      conditions: token.conditions,
      exhaustion: token.exhaustion,
      skillBonuses,
    },
    rules,
  );

export type Noticed = { noticed: ZoneNotice[]; marks: ZoneMark[] };

/** What `token` notices as it walks `cells` from where it stands, or null when it does not look for the board's party or its reads fail. */
export type Noticing = (
  board: LoadedBoard,
  token: BoardToken,
  cells: readonly Cell[],
  vision: VisionPolicy,
) => Promise<Noticed | null>;

export function createNoticing(
  store: Pick<BoardStore, 'marksOf'>,
  notice: NoticeDeps | undefined,
): Noticing {
  return async (board, token, cells, vision) => {
    if (!notice) return null;
    const perception = notice.perceptionFor(board.profileId);
    if (!perception || !looksForParty(token)) return null;
    const senses = await readSenses(store, notice.skills, board, token);
    if (senses === null) return null;
    const [skills, stored] = senses;
    const hiders = hidingZones(board.tokens, board.map.width);
    const path = [{ x: token.x, y: token.y }, ...cells];
    const noticed = lookAlong(board, token, path, hiders, skills, { vision, perception });
    return { noticed, marks: betterMarks(noticed, stored, token.id, hiders) };
  };
}
