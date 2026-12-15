import type { BoardToken } from '../../../domain/board/BoardToken';
import { MAX_COPIES } from '../../../domain/board/BoardToken';
import { MAX_LABEL_LENGTH, type TokenSide } from '../../../domain/board/GridMap';
import type { Seat } from '../../campaign/CampaignSeats';
import type { PatchTokenRequest } from '../BoardGateway';
import { SIDE_LABELS } from '../editor/entities';
import { PIECE_KINDS } from './pieces';

/** What the game master changes of a token with one entry of its menu. */
export type TokenPatch = Pick<PatchTokenRequest, 'hidden' | 'side' | 'label' | 'ownerId'>;

/** `leave` asks, before a token of the party leaves it for `leave`. */
export type MenuStep = 'root' | 'side' | 'owner' | 'rename' | 'copies' | { leave: TokenSide };

export type PatchCommand = { kind: 'patch'; patch: TokenPatch; done: string };

export type MenuCommand =
  | { kind: 'step'; step: MenuStep }
  | PatchCommand
  | { kind: 'copy'; count: number; done: string }
  | { kind: 'removeCopies'; done: string }
  | { kind: 'remove'; done: string };

export type MenuEntry = { id: string; label: string; command: MenuCommand };

/** A person of the table who may carry a token of the party. */
export type Person = { userId: string; label: string };

/** The people sitting at the table, by their name or else by their seat. */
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

/** How many copies the menu offers to make at once: more are made in more goes. */
const COPY_CHOICES = [1, 2, 3, 4] as const;

const copiesWord = (count: number): string => (count === 1 ? '1 copia' : `${count} copias`);

/** Whether the token is a copy or has copies: a difference between them would tell which is real. */
export const isLinked = (token: BoardToken, tokens: readonly BoardToken[]): boolean =>
  token.copyOf !== null || tokens.some((other) => other.copyOf === token.id);

/** The entries of the menu of a token with copies, or of a copy: it is not changed until the copies are gone. */
function linkedEntries(token: BoardToken): MenuEntry[] {
  return [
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

/** How many copies to make of a token, as many as the menu offers. */
export const copiesEntries = (token: BoardToken): MenuEntry[] =>
  COPY_CHOICES.filter((count) => count <= MAX_COPIES).map((count) => ({
    id: `copies-${count}`,
    label: copiesWord(count),
    command: {
      kind: 'copy',
      count,
      done: `«${token.label}» tiene ${copiesWord(count)} a su lado: solo tú sabes cuál es la real.`,
    },
  }));

/**
 * The entries of the menu of a token. Hiding is not offered for a token of the party, which players
 * always see, and an owner only for one that is. A token that is a copy, or has copies, is only
 * copied again or has its copies taken away, or is removed. Scenery is not copied.
 */
export function rootEntries(token: BoardToken, tokens: readonly BoardToken[] = []): MenuEntry[] {
  if (isLinked(token, tokens)) return linkedEntries(token);
  const party = token.side === 'party';
  return [
    ...(party
      ? []
      : [
          {
            id: 'hidden',
            label: token.hidden ? 'Mostrar a los jugadores' : 'Ocultar a los jugadores',
            command: {
              kind: 'patch' as const,
              patch: { hidden: !token.hidden },
              done: token.hidden
                ? `${quoted(token)} se muestra a los jugadores.`
                : `${quoted(token)} queda oculta a los jugadores.`,
            },
          },
        ]),
    going('side', 'Cambiar bando', 'side'),
    going('rename', 'Renombrar', 'rename'),
    ...(party ? [going('owner', 'Asignar quién la lleva', 'owner')] : []),
    ...(token.side === 'ambient' ? [] : [going('copies', 'Hacer copias', 'copies')]),
    removeEntry(token),
  ];
}

/** What changing to `side` asks of the server: a hidden token that joins the party is shown at the same time, as the party is never hidden. */
const sidePatch = (token: BoardToken, side: TokenSide): TokenPatch =>
  side === 'party' && token.hidden ? { side, hidden: false } : { side };

const sideCommand = (token: BoardToken, side: TokenSide): PatchCommand => ({
  kind: 'patch',
  patch: sidePatch(token, side),
  done: `${quoted(token)} cambia de bando: ahora es ${SIDE_LABELS[side].toLowerCase()}.`,
});

/**
 * The sides a token may change to, all but its own. A token of the party that somebody carries asks
 * first: it leaves the party, loses its owner and its seat is left with no token.
 */
export function sideEntries(token: BoardToken): MenuEntry[] {
  return PIECE_KINDS.filter((kind) => kind.side !== token.side).map((kind) => ({
    id: `side-${kind.side}`,
    label: kind.label,
    command:
      token.side === 'party' && token.ownerId !== null
        ? { kind: 'step', step: { leave: kind.side } }
        : sideCommand(token, kind.side),
  }));
}

/** The question before a token of the party that somebody carries leaves it. */
export const leaveNotice = (token: BoardToken): string =>
  `${token.label} deja de ser del grupo y su plaza se queda sin ficha.`;

/** Nobody, and each person of the table but the one who carries the token already. */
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

/** The entries of a step of the menu; renaming has none, it asks for a name. */
export function entriesOf(
  step: MenuStep,
  token: BoardToken,
  people: readonly Person[],
  tokens: readonly BoardToken[] = [],
): MenuEntry[] {
  if (typeof step === 'object') {
    return [
      { id: 'leave-confirm', label: 'Cambiar', command: sideCommand(token, step.leave) },
      { id: 'leave-cancel', label: 'Cancelar', command: { kind: 'step', step: 'root' } },
    ];
  }
  if (step === 'side') return sideEntries(token);
  if (step === 'owner') return ownerEntries(token, people);
  if (step === 'copies') return copiesEntries(token);
  return step === 'root' ? rootEntries(token, tokens) : [];
}

/** The change that a typed name makes, or null when it is empty or the name it already has. */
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
