import type { WantedFoe } from '../../../domain/board/encounter/placeFoes';
import type { DossierFoe } from '../../../domain/campaign/dossier/Dossier';

export const ENCOUNTER_READY_MESSAGE = 'El encuentro ya estaba preparado: no hay nada que añadir.';
export const ENCOUNTER_NOT_HERE_MESSAGE =
  'La mesa no está en el tablero de este lugar: lleva primero al grupo aquí.';

const join = (parts: readonly string[]): string =>
  parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}`;

/** `2 × Gul y 1 × Sombra`: how many of each name, in the order the names first come. */
function tally(names: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return join([...counts].map(([name, count]) => `${count} × ${name}`));
}

/** What was done, said in one line: the foes placed, those that did not fit and those the bestiary does not have. */
export function encounterMessage(
  placed: readonly WantedFoe[],
  left: readonly WantedFoe[],
  unknown: readonly DossierFoe[],
): string {
  return [
    placed.length === 0
      ? null
      : `Encuentro preparado: ${tally(placed.map(({ name }) => name))}, ocultos.`,
    left.length === 0 ? null : `No caben todos: faltan ${tally(left.map(({ name }) => name))}.`,
    unknown.length === 0
      ? null
      : `No están en el bestiario: ${join(unknown.map(({ monsterId, count }) => `${count} × ${monsterId}`))}.`,
  ]
    .filter((sentence) => sentence !== null)
    .join(' ');
}
