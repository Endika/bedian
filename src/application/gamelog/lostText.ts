import { GM_DOING_TEXT } from '../table/gmDoingText';
import type { GmLost } from './GameEvent';

const WHY: Record<Exclude<GmLost['reason'], 'out_of_budget'>, string> = {
  timeout: 'se le ha acabado el tiempo',
  unavailable: 'ha dejado de responder',
  invalid_reply: 'se ha hecho un lío',
};

export function lostText({ reason, doing = 'reading' }: GmLost): string {
  if (reason === 'out_of_budget') {
    return 'El máster no ha podido contestar: no queda IA que gastar por ahora.';
  }
  return `El máster estaba ${GM_DOING_TEXT[doing]} y ${WHY[reason]}. Lo que haya cambiado sigue ahí: escribidlo otra vez.`;
}
