import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../auth/messages';
import { type AiFailureInput, classifyAiFailure } from './aiFailure';

/** What the feature offers to do when the AI cannot be used: it finishes "vuelve más tarde, o ...". */
export type AiFallback = { instead: string };

const BRIDGE_HINT = ' Arranca el puente con npm run gm:bridge.';

/**
 * The sentence for a failure that is about the AI as a whole and not about one request; a failure
 * of the moment is worded by each feature (see `isMomentFailure`). The hint about the local
 * bridge exists only in `npm run dev`.
 */
export function aiFailureMessage(failure: AiFailureInput, { instead }: AiFallback): string {
  switch (classifyAiFailure(failure)) {
    case 'not_configured':
      return failure.error === 'bridge_down'
        ? `El puente de IA no responde: no se puede usar ahora.${import.meta.env.DEV ? BRIDGE_HINT : ''}`
        : 'La IA no está configurada en este entorno: no se puede usar aquí.';
    case 'unavailable':
      return `La IA no está disponible ahora mismo: vuelve a probar dentro de un rato, o ${instead}.`;
    case 'budget':
      return budgetMessage(failure.scope, instead);
    case 'network':
      return NETWORK_MESSAGE;
    case 'retry':
      return UNKNOWN_MESSAGE;
  }
}

function budgetMessage(scope: AiFailureInput['scope'], instead: string): string {
  if (scope === 'daily') {
    return `Hoy ya se ha gastado lo previsto para la IA: vuelve mañana, o ${instead}.`;
  }
  if (scope === 'monthly') {
    return `Este mes ya se ha gastado lo previsto para la IA: vuelve el mes que viene, o ${instead}.`;
  }
  return `Se ha gastado lo previsto para la IA: vuelve más tarde, o ${instead}.`;
}
