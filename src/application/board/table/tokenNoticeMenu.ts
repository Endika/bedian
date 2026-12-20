import type { BoardToken } from '../../../domain/board/BoardToken';
import type { MenuEntry } from './tokenMenu';

/** What the difficulty does to a token: the one it is left with, `'stealth'` for the one its Stealth makes, null for none, and what to say of it. */
export type NoticeDcCommand = { kind: 'noticeDc'; dc: number | 'stealth' | null; done: string };

/** The step of the menu where the difficulty to notice a hidden token is chosen. */
export const NOTICE_STEP = 'notice';

/** The difficulties the menu offers, from the easy to what only a keen eye makes out. */
const offered = (): readonly number[] => [8, 10, 12, 15, 18, 20, 25];

const quoted = (token: BoardToken): string => `La ficha «${token.label}»`;

/** Whether the token can be given a difficulty to be noticed: it hides, and it is no token of the party. */
const hides = (token: BoardToken): boolean => token.hidden && token.side !== 'party';

/** What the entry that opens the choice says of the difficulty the token has. */
const currentWord = ({ noticeDc }: BoardToken): string =>
  noticeDc === null ? 'nadie la nota' : `CD ${noticeDc}`;

/** The entry of the menu that opens the choice of how hard it is to notice a token that hides; none for one that does not. */
export const noticeEntries = (token: BoardToken): MenuEntry[] =>
  hides(token)
    ? [
        {
          id: 'notice',
          label: `Que la noten (${currentWord(token)})`,
          command: { kind: 'step', step: NOTICE_STEP },
        },
      ]
    : [];

const chosen = (id: string, label: string, token: BoardToken, dc: NoticeDcCommand['dc']) => ({
  id,
  label,
  command: {
    kind: 'noticeDc' as const,
    dc,
    done:
      dc === null
        ? `${quoted(token)} se esconde sin que nadie pueda notarla.`
        : `${quoted(token)} se esconde y el grupo podrá notarla.`,
  },
});

/**
 * The choices of that step: the difficulty its Stealth makes when it is a creature of the bestiary, each of the usual
 * difficulties but the one it has, and none at all. Asking for what the token has changes nothing, so it is not offered.
 */
export function noticeChoices(token: BoardToken): MenuEntry[] {
  return [
    ...(token.monsterId === null
      ? []
      : [chosen('notice-stealth', 'Según su Sigilo', token, 'stealth')]),
    ...offered()
      .filter((dc) => dc !== token.noticeDc)
      .map((dc) => chosen(`notice-${dc}`, `CD ${dc}`, token, dc)),
    ...(token.noticeDc === null ? [] : [chosen('notice-none', 'Que nadie la note', token, null)]),
  ];
}
