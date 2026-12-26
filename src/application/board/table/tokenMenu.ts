import type { BoardToken } from '../../../domain/board/BoardToken';
import { COVER_SIDES, type TokenCover } from '../../../domain/board/BoardToken';
import { MAX_LABEL_LENGTH, TOKEN_SIDES, type TokenSide } from '../../../domain/board/GridMap';
import type { Seat } from '../../campaign/CampaignSeats';
import { ATTACK_WITH, END_TURN, SAVE_WITH } from '../../combat/combatTexts';
import { counted } from '../../shared/plural';
import type { PatchTokenRequest } from '../BoardGateway';
import { SIDE_LABELS } from '../editor/entities';
import {
  type BarStep,
  type BarsCommand,
  barEntries,
  barsEntry,
  barsListEntries,
  isBarStep,
  mayAdjustToken,
} from './tokenBarsMenu';
import { type BORDER_STEP, type BorderCommand, borderEntry } from './tokenBorderMenu';
import { type CONDITIONS_STEP, conditionsEntry } from './tokenConditionsMenu';
import { clearHpCommand, type HpKind, hitPointsOf, keepsMaximum } from './tokenHp';
import { NOTICE_STEP, type NoticeDcCommand, noticeChoices, noticeEntries } from './tokenNoticeMenu';

export type TokenPatch = Pick<
  PatchTokenRequest,
  'hidden' | 'side' | 'label' | 'ownerId' | 'hp' | 'conditions' | 'exhaustion'
>;

export const ATTACK_WITH_STEP = 'attack-with';
export const SAVE_WITH_STEP = 'save-with';

/** `leave` confirms a token leaving the party; `cover` asks the name the group will see. */
export type MenuStep =
  | 'root'
  | 'side'
  | 'owner'
  | 'rename'
  | 'copies'
  | 'cover'
  | { leave: TokenSide }
  | CoverStep
  | { hp: HpKind }
  | 'bars'
  | typeof ATTACK_WITH_STEP
  | typeof SAVE_WITH_STEP
  | typeof BORDER_STEP
  | typeof NOTICE_STEP
  | typeof CONDITIONS_STEP
  | BarStep;

type CoverSide = (typeof COVER_SIDES)[number];

export type CoverStep = { cover: CoverSide };

export type DisguiseCommand = TypedCover & { kind: 'disguise'; side: CoverSide; done: string };

export type TypedCover = Pick<TokenCover, 'label' | 'portrait'>;

export type PatchCommand = { kind: 'patch'; patch: TokenPatch; done: string };

export type MenuCommand =
  | { kind: 'step'; step: MenuStep }
  | { kind: 'sheet' }
  | { kind: 'endTurn' }
  | { kind: 'route' }
  | PatchCommand
  | { kind: 'copy'; count: number; done: string }
  | { kind: 'removeCopies'; done: string }
  | DisguiseCommand
  | { kind: 'reveal'; done: string }
  | { kind: 'remove'; done: string }
  | BarsCommand
  | BorderCommand
  | NoticeDcCommand;

export type ServerCommand = Exclude<MenuCommand, { kind: 'step' | 'sheet' | 'endTurn' | 'route' }>;

export type MenuEntry = { id: string; label: string; command: MenuCommand };

export const sheetEntry: MenuEntry = {
  id: 'sheet',
  label: 'Ver ficha',
  command: { kind: 'sheet' },
};

/** None for scenery; only `current` for a character. */
function hpEntries(token: BoardToken): MenuEntry[] {
  if (token.side === 'ambient') return [];
  if (hitPointsOf(token) === null) {
    return keepsMaximum(token) ? [] : [going('hp-set', 'Dar PG', { hp: 'set' })];
  }
  return [
    going('hp-damage', 'Daño', { hp: 'damage' }),
    going('hp-heal', 'Curación', { hp: 'heal' }),
    going('hp-set', 'Fijar PG', { hp: 'set' }),
    ...(keepsMaximum(token)
      ? []
      : [{ id: 'hp-clear', label: 'Quitar PG', command: clearHpCommand(token) }]),
  ];
}

const barsEntries = (token: BoardToken): MenuEntry[] =>
  token.side === 'ambient' ? [] : [barsEntry];

const conditionsEntries = (token: BoardToken): MenuEntry[] =>
  token.side === 'ambient' ? [] : [conditionsEntry];

export type Person = { userId: string; label: string };

export const seatPeople = (seats: readonly Seat[]): Person[] =>
  seats.flatMap((seat) =>
    seat.userId === null
      ? []
      : [{ userId: seat.userId, label: seat.displayName ?? `Plaza ${seat.position}` }],
  );

const going = (id: string, label: string, step: MenuStep): MenuEntry => ({
  id,
  label,
  command: { kind: 'step', step },
});

const quoted = (token: BoardToken): string => `La ficha «${token.label}»`;

const COPY_CHOICES = [1, 2, 3, 4] as const;

const copiesWord = (count: number): string => counted(count, 'copia', 'copias');

/** Any difference between them would tell which is real. */
export const isLinked = (token: BoardToken, tokens: readonly BoardToken[]): boolean =>
  token.copyOf !== null || tokens.some((other) => other.copyOf === token.id);

/** Not changed until the copies are gone. */
function linkedEntries(token: BoardToken): MenuEntry[] {
  return [
    sheetEntry,
    ...(token.copyOf === null ? [going('copies', 'Hacer más copias', 'copies')] : []),
    {
      id: 'remove-copies',
      label: 'Quitar copias',
      command: { kind: 'removeCopies', done: `Las copias de «${token.label}» se desvanecen.` },
    },
    removeEntry(token),
  ];
}

const removeEntry = (token: BoardToken): MenuEntry => ({
  id: 'remove',
  label: 'Quitar',
  command: { kind: 'remove', done: `${quoted(token)} sale del tablero.` },
});

export const copiesEntries = (token: BoardToken): MenuEntry[] =>
  COPY_CHOICES.map((count) => ({
    id: `copies-${count}`,
    label: copiesWord(count),
    command: {
      kind: 'copy',
      count,
      done: `«${token.label}» tiene ${copiesWord(count)} a su lado: solo tú sabes cuál es la real.`,
    },
  }));

export const asksCover = (step: MenuStep): step is CoverStep =>
  typeof step === 'object' && 'cover' in step;

/** A foe or neutral that is nobody's character. */
const canBeDisguised = (token: BoardToken): boolean =>
  (token.side === 'foe' || token.side === 'neutral') && token.characterId === null;

/** Name and side stay; only the cover or the truth changes. */
function disguisedEntries(token: BoardToken): MenuEntry[] {
  return [
    sheetEntry,
    ...hpEntries(token),
    ...barsEntries(token),
    ...conditionsEntries(token),
    borderEntry,
    hiddenEntry(token),
    ...noticeEntries(token),
    going('cover', 'Cambiar disfraz', 'cover'),
    {
      id: 'reveal',
      label: 'Revelar',
      command: { kind: 'reveal', done: `${quoted(token)} deja ver quién es.` },
    },
    removeEntry(token),
  ];
}

export const showCommand = (token: BoardToken): PatchCommand => ({
  kind: 'patch',
  patch: { hidden: false },
  done: `${quoted(token)} se muestra a los jugadores.`,
});

const hiddenCommand = (token: BoardToken): PatchCommand =>
  token.hidden
    ? showCommand(token)
    : {
        kind: 'patch',
        patch: { hidden: true },
        done: `${quoted(token)} queda oculta a los jugadores.`,
      };

const hiddenEntry = (token: BoardToken): MenuEntry => ({
  id: 'hidden',
  label: token.hidden ? 'Mostrar a los jugadores' : 'Ocultar a los jugadores',
  command: hiddenCommand(token),
});

const coverEntries = (): MenuEntry[] =>
  COVER_SIDES.map((side) => ({
    id: `cover-${side}`,
    label: `Que parezca ${SIDE_LABELS[side].toLowerCase()}`,
    command: { kind: 'step', step: { cover: side } },
  }));

/** Null when there is no name or it is what the token already is. */
export function coverCommand(
  token: BoardToken,
  side: CoverSide,
  { label: typed, portrait }: TypedCover,
): DisguiseCommand | null {
  const label = [...typed.trim()].slice(0, MAX_LABEL_LENGTH).join('');
  return label === '' || (label === token.label && side === token.side && portrait === null)
    ? null
    : {
        kind: 'disguise',
        label,
        side,
        portrait,
        done: `${quoted(token)} se muestra al grupo como «${label}», ${SIDE_LABELS[side].toLowerCase()}: solo tú sabes quién es.`,
      };
}

/**
 * No hiding for the party (players always see it), an owner only for the party. Linked tokens can
 * only be copied, uncopied or removed. Scenery is not copied.
 */
export function rootEntries(
  token: BoardToken,
  tokens: readonly BoardToken[],
  inTurn = false,
): MenuEntry[] {
  const entries = ownEntries(token, tokens);
  return inTurn ? [sheetEntry, ...turnEntries(), ...entries.slice(1)] : entries;
}

const turnEntries = (): MenuEntry[] => [
  going('attack-with', ATTACK_WITH, ATTACK_WITH_STEP),
  going('save-with', SAVE_WITH, SAVE_WITH_STEP),
  { id: 'end-turn', label: END_TURN, command: { kind: 'endTurn' } },
];

function ownEntries(token: BoardToken, tokens: readonly BoardToken[]): MenuEntry[] {
  if (isLinked(token, tokens)) return linkedEntries(token);
  if (token.cover) return disguisedEntries(token);
  const party = token.side === 'party';
  return [
    sheetEntry,
    ...hpEntries(token),
    ...barsEntries(token),
    ...conditionsEntries(token),
    borderEntry,
    ...(party ? [] : [hiddenEntry(token)]),
    ...noticeEntries(token),
    going('side', 'Cambiar bando', 'side'),
    going('rename', 'Renombrar', 'rename'),
    ...(party ? [going('owner', 'Asignar quién la lleva', 'owner')] : []),
    ...(canBeDisguised(token) ? [going('cover', 'Disfrazar', 'cover')] : []),
    ...(token.side === 'ambient' ? [] : [going('copies', 'Hacer copias', 'copies')]),
    removeEntry(token),
  ];
}

/** A hidden token joining the party is shown at once: the party is never hidden. */
const sidePatch = (token: BoardToken, side: TokenSide): TokenPatch =>
  side === 'party' && token.hidden ? { side, hidden: false } : { side };

const sideCommand = (token: BoardToken, side: TokenSide): PatchCommand => ({
  kind: 'patch',
  patch: sidePatch(token, side),
  done: `${quoted(token)} cambia de bando: ahora es ${SIDE_LABELS[side].toLowerCase()}.`,
});

/** A carried party token asks first: it loses its owner and its seat is left with no token. */
export function sideEntries(token: BoardToken): MenuEntry[] {
  return TOKEN_SIDES.filter((side) => side !== token.side).map((side) => ({
    id: `side-${side}`,
    label: SIDE_LABELS[side],
    command:
      token.side === 'party' && token.ownerId !== null
        ? { kind: 'step', step: { leave: side } }
        : sideCommand(token, side),
  }));
}

export const leaveNotice = (token: BoardToken): string =>
  `${token.label} deja de ser del grupo y su plaza se queda sin ficha.`;

export function ownerEntries(token: BoardToken, people: readonly Person[]): MenuEntry[] {
  return [
    ...(token.ownerId === null
      ? []
      : [
          {
            id: 'owner-none',
            label: 'Que no la lleve nadie',
            command: {
              kind: 'patch' as const,
              patch: { ownerId: null },
              done: `${quoted(token)} se queda sin quien la lleve.`,
            },
          },
        ]),
    ...people
      .filter((person) => person.userId !== token.ownerId)
      .map((person) => ({
        id: `owner-${person.userId}`,
        label: person.label,
        command: {
          kind: 'patch' as const,
          patch: { ownerId: person.userId },
          done: `${quoted(token)} la lleva ahora ${person.label}.`,
        },
      })),
  ];
}

/**
 * Steps that ask for text have none. A player gets the sheet and, for their token, bars and border.
 */
export function entriesOf(
  step: MenuStep,
  token: BoardToken,
  people: readonly Person[],
  tokens: readonly BoardToken[],
  isGm: boolean,
  userId: string,
  inTurn = false,
): MenuEntry[] {
  const mayAdjust = mayAdjustToken(token, userId, isGm);
  if (step === 'bars') return mayAdjust ? barsListEntries(token) : [];
  if (isBarStep(step)) return mayAdjust && step.bar === 'open' ? barEntries(token, step.place) : [];
  if (!isGm) {
    return step === 'root' ? [sheetEntry, ...(mayAdjust ? [barsEntry, borderEntry] : [])] : [];
  }
  if (typeof step === 'object') {
    if ('cover' in step || 'hp' in step) return [];
    return [
      { id: 'leave-confirm', label: 'Cambiar', command: sideCommand(token, step.leave) },
      { id: 'leave-cancel', label: 'Cancelar', command: { kind: 'step', step: 'root' } },
    ];
  }
  if (step === NOTICE_STEP) return noticeChoices(token);
  if (step === 'side') return sideEntries(token);
  if (step === 'owner') return ownerEntries(token, people);
  if (step === 'copies') return copiesEntries(token);
  if (step === 'cover') return coverEntries();
  return step === 'root' ? rootEntries(token, tokens, inTurn) : [];
}

/** Null when empty or unchanged. */
export function renameCommand(token: BoardToken, typed: string): PatchCommand | null {
  const label = [...typed.trim()].slice(0, MAX_LABEL_LENGTH).join('');
  return label === '' || label === token.label
    ? null
    : {
        kind: 'patch',
        patch: { label },
        done: `${quoted(token)} ahora se llama «${label}».`,
      };
}
