import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../auth/messages';
import { type AiFailureInput, classifyAiFailure } from './aiFailure';

/** What the feature offers to do when the AI cannot be used: it finishes "vuelve más tarde, o ...". */
export type AiFallback = { instead: string };

const BRIDGE_HINT =
  ' Arranca el puente con npm run gm:bridge y abre la web en http://localhost:5173.';

/**
 * The sentence for a failure that is about the AI as a whole and not about one request; a failure
 * of the moment is worded by each feature (see `isMomentFailure`). The hint about the local
 * bridge exists only in `npm run dev`.
 */
export function aiFailureMessage(failure: AiFailureInput, { instead }: AiFallback): string {
  switch (classifyAiFailure(failure)) {
    case 'not_configured':
      return failure.error === 'bridge_down'
        ? `El puente de la taberna está cortado: el puente de IA no responde. Vuelve a probar dentro de un rato.${import.meta.env.DEV ? BRIDGE_HINT : ''}`
        : `La taberna aún no tiene narrador: la IA no está activada en esta instalación. Mientras tanto, ${instead}.`;
    case 'unavailable':
      return `La taberna del narrador está cerrada: la IA no está disponible ahora mismo. Vuelve a probar dentro de un rato, o ${instead}.`;
    case 'budget':
      return budgetMessage(failure.scope, instead);
    case 'network':
      return NETWORK_MESSAGE;
    case 'retry':
      return UNKNOWN_MESSAGE;
  }
}

function budgetMessage(scope: AiFailureInput['scope'], instead: string): string {
  const empty = 'El narrador se ha quedado sin monedas:';
  if (scope === 'daily') {
    return `${empty} hoy ya se ha gastado lo previsto para la IA. Vuelve mañana, o ${instead}.`;
  }
  if (scope === 'monthly') {
    return `${empty} este mes ya se ha gastado lo previsto para la IA. Vuelve el mes que viene, o ${instead}.`;
  }
  return `${empty} ya se ha gastado lo previsto para la IA. Vuelve más tarde, o ${instead}.`;
}
