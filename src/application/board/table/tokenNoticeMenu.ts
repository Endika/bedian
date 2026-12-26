import type { BoardToken } from '../../../domain/board/BoardToken';
import type { MenuEntry } from './tokenMenu';

export type NoticeDcCommand = { kind: 'noticeDc'; dc: number | 'stealth' | null; done: string };

export const NOTICE_STEP = 'notice';

const offered = (): readonly number[] => [8, 10, 12, 15, 18, 20, 25];

const quoted = (token: BoardToken): string => `La ficha «${token.label}»`;

/** Hidden and not of the party. */
const hides = (token: BoardToken): boolean => token.hidden && token.side !== 'party';

const currentWord = ({ noticeDc }: BoardToken): string =>
  noticeDc === null ? 'nadie la nota' : `CD ${noticeDc}`;

/** Only for a token that hides. */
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

/** Stealth only for a bestiary creature. The current value is not offered. */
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
