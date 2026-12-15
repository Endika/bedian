import type { GmToolReport } from './GmGateway';
import type { NarrationBlock } from './narration';
import type { ProposedCall } from './proposals';

type Names = Readonly<Record<string, string>>;

const SOMEONE = 'alguien';
const SOMETHING = 'una ficha';

const text = (value: unknown) =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : '';

/** What the gm reads of a call that will run when the proposal is approved. */
export function describeCall(call: ProposedCall, names: Names): string {
  const { args } = call;
  if (call.name === 'move_token') {
    const who = names[text(args.tokenId)] ?? SOMETHING;
    return `Mover a ${who} a la casilla (${text(args.x)}, ${text(args.y)})`;
  }
  if (call.name === 'request_roll') {
    const reason = text(args.reason);
    const secret = args.visibility === 'gm' ? ', en secreto' : '';
    return `Tirar ${text(args.dice)}${reason === '' ? '' : ` para «${reason}»`}${secret}`;
  }
  return 'Una acción que todavía no se puede hacer en la mesa';
}

/** The speaker of a block as the gm and the table read it. */
export function speakerOf(block: NarrationBlock, names: Names): string {
  return block.kind === 'speech' ? (names[block.speakerId] ?? SOMEONE) : 'Narración';
}

const DONE: Readonly<Record<string, string>> = {
  move_token: 'Ficha movida.',
  request_roll: 'Tirada hecha.',
};

const NOT_DONE: Readonly<Record<string, string>> = {
  move_token: 'No se pudo mover la ficha',
  request_roll: 'No se pudo hacer la tirada',
};

const REASONS: Readonly<Record<string, string>> = {
  move_refused: 'el movimiento no está permitido',
  move_blocked: 'algo se interpone en el camino',
  no_route: 'no hay camino hasta esa casilla',
  already_there: 'ya está en esa casilla',
  stale_version: 'la mesa ha cambiado mientras tanto',
  token_not_found: 'esa ficha ya no está',
  board_not_found: 'ese tablero ya no está',
  rate_limited: 'se han hecho demasiadas tiradas seguidas',
};

/** What each call of an approved proposal came to, in a line each. */
export function describeReport(report: GmToolReport): string {
  const name = String(report.name);
  if (report.ok) return DONE[name] ?? 'Acción hecha.';
  return `${NOT_DONE[name] ?? 'No se pudo hacer una acción'}: ${REASONS[report.code] ?? 'algo ha fallado'}.`;
}
