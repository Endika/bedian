import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import type { LinkedDossier } from '../../../domain/campaign/dossier/linkLegacyDossier';
import { MAX_DOSSIER_BYTES } from '../../../domain/campaign/dossier/parseDossier';

const ENCOUNTER_PATH = /^encounters\[(\d+)\]/;
const CLEANED_PATH = /^(encounters|scenes)\[(\d+)\]/;

/** The notice for the encounters that were linked on opening, or null when none were. */
export function linkedNotice(paths: readonly string[]): string | null {
  const encounters = new Set(
    paths.flatMap((path) => {
      const match = ENCOUNTER_PATH.exec(path);
      return match ? [match[1]] : [];
    }),
  );
  if (encounters.size === 0) return null;
  return encounters.size === 1
    ? 'Hemos enlazado 1 encuentro con su lugar o sus enemigos a partir del texto. Revisa y guarda.'
    : `Hemos enlazado ${encounters.size} encuentros con sus lugares y enemigos a partir del texto. Revisa y guarda.`;
}

const INVALID =
  'No hemos enlazado los encuentros a partir del texto porque el dosier guardado tiene algún dato fuera de los límites. Revisa el dosier; puedes enlazarlos a mano.';

export function skippedNotice(skipped: LinkedDossier['skipped']): string | null {
  if (skipped === null) return null;
  if (skipped === 'invalid') return INVALID;
  return `No hemos enlazado los encuentros a partir del texto porque el dosier pasaría de ${MAX_DOSSIER_BYTES / 1024} KB. Puedes enlazarlos a mano.`;
}

/** Where a dropped link was: the encounter or scene, by its title or its number. */
function whereCleaned(dossier: Dossier, path: string): string {
  const [, section, at] = CLEANED_PATH.exec(path)!;
  const index = Number(at);
  const [noun, list] =
    section === 'encounters' ? ['encuentro', dossier.encounters] : ['escena', dossier.scenes];
  const title = list[index]!.title.trim();
  return title ? `${noun} «${title}»` : `${noun} ${index + 1}`;
}

/** What was taken out when saving: links to places the dossier no longer has, and where they were. */
export function cleanedNotice(dossier: Dossier, cleaned: readonly string[]): string | null {
  if (cleaned.length === 0) return null;
  const places = [...new Set(cleaned.map((path) => whereCleaned(dossier, path)))].join('; ');
  const what =
    cleaned.length === 1
      ? 'Se ha quitado 1 enlace a un lugar que ya no existe'
      : `Se han quitado ${cleaned.length} enlaces a lugares que ya no existen`;
  return `${what} (${places}).`;
}

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** What to ask before a place that encounters or scenes point at is taken out. */
export function removePlaceQuestion(place: {
  name: string;
  encounters: number;
  scenes: number;
}): string {
  const used = [
    place.encounters > 0 ? count(place.encounters, 'encuentro', 'encuentros') : null,
    place.scenes > 0 ? count(place.scenes, 'escena', 'escenas') : null,
  ]
    .filter(Boolean)
    .join(' y ');
  const which = place.name ? `El lugar «${place.name}»` : 'Este lugar';
  return `${which} está enlazado con ${used}. Si lo quitas, se quedan sin ese lugar; sus textos no cambian. ¿Quitarlo?`;
}

/** What a search of the bestiary found: how many, or that it cut the list. */
export function monsterResultsText(shown: number, total: number): string {
  if (total === 0) return 'Ningún monstruo se llama así.';
  if (total > shown) return `Mostrando ${shown} de ${total}: escribe más para acotar.`;
  return `${total} ${total === 1 ? 'resultado' : 'resultados'}.`;
}

/** The same, for a dossier that was opened with them already gone. */
export function openedCleanedNotice(dossier: Dossier, cleaned: readonly string[]): string | null {
  const notice = cleanedNotice(dossier, cleaned);
  return notice && `${notice} Se guardará con tu próximo cambio.`;
}
