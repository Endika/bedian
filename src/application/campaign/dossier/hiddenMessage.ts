import { CLUE_ZONE_KINDS, type GridMap } from '../../../domain/board/GridMap';

/** Never which or where. */
export function hiddenMessage(map: Pick<GridMap, 'zones'>): string {
  const count = map.zones.filter((zone) => CLUE_ZONE_KINDS.includes(zone.kind)).length;
  if (count === 0) return 'La IA no ha escondido trampas ni secretos en este mapa.';
  if (count === 1) return 'El mapa tiene 1 trampa o secreto escondido.';
  return `El mapa tiene ${count} trampas y secretos escondidos.`;
}
