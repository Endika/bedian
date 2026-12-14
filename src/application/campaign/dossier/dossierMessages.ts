import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../../auth/messages';
import type { DossierError } from './DossierRepository';

const MESSAGES: Record<DossierError, string> = {
  forbidden:
    'El dosier es cosa de quien dirige la mesa: solo esa persona puede abrirlo o cambiarlo.',
  conflict:
    'Alguien ha guardado el dosier mientras lo editabas. Recarga para ver la última versión antes de seguir.',
  invalid:
    'El dosier se pasa de los límites: acorta algún texto o quita elementos y vuelve a guardar.',
  network: NETWORK_MESSAGE,
  unknown: UNKNOWN_MESSAGE,
};

export function dossierErrorMessage(error: DossierError): string {
  return MESSAGES[error];
}
