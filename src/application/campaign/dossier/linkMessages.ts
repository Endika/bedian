import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import type { LinkedDossier } from '../../../domain/campaign/dossier/linkFoes';
import { MAX_DOSSIER_BYTES } from '../../../domain/campaign/dossier/parseDossier';
import { andList } from '../../shared/lists';
import { counted } from '../../shared/plural';

const CLEANED_PATH = /^(encounters|scenes)\[(\d+)\]/;

/** One path each; null when none. */
export function linkedNotice(paths: readonly string[]): string | null {
  if (paths.length === 0) return null;
  return `Hemos enlazado ${counted(paths.length, 'encuentro', 'encuentros')} con sus enemigos a partir del texto. Revisa y guarda.`;
}

const INVALID =
  'No hemos enlazado los encuentros a partir del texto porque el dosier guardado tiene algún dato fuera de los límites. Revisa el dosier; puedes enlazarlos a mano.';

export function skippedNotice(skipped: LinkedDossier['skipped']): string | null {
  if (skipped === null) return null;
  if (skipped === 'invalid') return INVALID;
  return `No hemos enlazado los encuentros a partir del texto porque el dosier pasaría de ${MAX_DOSSIER_BYTES / 1024} KB. Puedes enlazarlos a mano.`;
}

/** By title or number. */
function whereCleaned(dossier: Dossier, path: string): string {
  const [, section, at] = CLEANED_PATH.exec(path)!;
  const index = Number(at);
  const [noun, list] =
    section === 'encounters' ? ['encuentro', dossier.encounters] : ['escena', dossier.scenes];
  const title = list[index]!.title.trim();
  return title ? `${noun} «${title}»` : `${noun} ${index + 1}`;
}

/** Links to what the dossier no longer has. */
export function cleanedNotice(dossier: Dossier, cleaned: readonly string[]): string | null {
  if (cleaned.length === 0) return null;
  const places = [...new Set(cleaned.map((path) => whereCleaned(dossier, path)))].join('; ');
  const what =
    cleaned.length === 1
      ? 'Se ha quitado 1 enlace a algo que ya no está en el dosier'
      : `Se han quitado ${cleaned.length} enlaces a cosas que ya no están en el dosier`;
  return `${what} (${places}).`;
}

export function removePlaceQuestion(place: {
  name: string;
  encounters: number;
  scenes: number;
}): string {
  const used = andList([
    ...(place.encounters > 0 ? [counted(place.encounters, 'encuentro', 'encuentros')] : []),
    ...(place.scenes > 0 ? [counted(place.scenes, 'escena', 'escenas')] : []),
  ]);
  const which = place.name ? `El lugar «${place.name}»` : 'Este lugar';
  return `${which} está enlazado con ${used}. Si lo quitas, se quedan sin ese lugar; sus textos no cambian. ¿Quitarlo?`;
}

export function monsterResultsText(shown: number, total: number): string {
  if (total === 0) return 'Ningún monstruo se llama así.';
  if (total > shown) return `Mostrando ${shown} de ${total}: escribe más para acotar.`;
  return `${counted(total, 'resultado', 'resultados')}.`;
}

export function openedCleanedNotice(dossier: Dossier, cleaned: readonly string[]): string | null {
  const notice = cleanedNotice(dossier, cleaned);
  return notice && `${notice} Se guardará con tu próximo cambio.`;
}
