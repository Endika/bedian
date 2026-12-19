import type { AttackOutcome } from './CombatGateway';

export const FALLS = { down: 'cae', dying: 'queda inconsciente', dead: 'muere' } as const;

/**
 * What the person is told at once of their attack, for the live region: the total, the armour class when the
 * server gave it (it never does for a foe), how it went, and what became of the target. An attack that could not be
 * judged is said so, and is not a miss.
 */
export function attackResultText(
  attack: AttackOutcome | null,
  names: { attack: string; target: string },
): string {
  if (attack === null)
    return `${names.attack} contra ${names.target}: hecho. El resultado está en el chat.`;
  const against = attack.against === null ? '' : ` contra CA ${attack.against}`;
  const lost = attack.damage === null ? '' : ` ${attack.damage} de daño.`;
  const how = {
    hit: `Impacta.${lost}`,
    crit: `¡Crítico!${lost}`,
    miss: 'Falla.',
    none: 'Sin resultado que contar.',
  };
  const fell = attack.fell === null ? '' : ` ${names.target} ${FALLS[attack.fell]}.`;
  return `${names.attack} contra ${names.target}: ${attack.total}${against}. ${how[attack.outcome ?? 'none']}${fell}`;
}
