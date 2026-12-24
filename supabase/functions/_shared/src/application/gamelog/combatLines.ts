// Generated from src/application/gamelog/combatLines.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CombatEffect, CombatMarker, CombatRoll, Who } from './combatEvents.ts';
import { actionPhrase, conditionPhrase, damagePhrase, OUTCOME_WORDS } from './combatLabels.ts';

export const UNKNOWN_NAME = 'Desconocido';

/** How a combat line calls someone: by name, or as «Desconocido» when the viewer cannot see who it is. */
export const called = (who: Who): string => (who === null ? UNKNOWN_NAME : who.name);

const crowd = (group: number | undefined): string =>
  (group ?? 1) > 1 ? ` (grupo de ${group})` : '';

function markerText(marker: CombatMarker): string {
  switch (marker.step) {
    case 'start':
      return '¡Combate!';
    case 'round':
      return `Asalto ${marker.round}`;
    case 'turn':
      return marker.who === undefined
        ? 'Nuevo turno'
        : `Turno de ${called(marker.who)}${(marker.group ?? 1) > 1 ? ` (${marker.group})` : ''}`;
    case 'end':
      return marker.reason === 'no_foes'
        ? 'Fin del combate: no quedan enemigos'
        : 'Fin del combate';
  }
}

function resultText(roll: CombatRoll): string {
  const word = OUTCOME_WORDS.get(roll.outcome);
  const harm =
    roll.damage === undefined
      ? undefined
      : `${roll.damage.total} de daño ${damagePhrase(roll.damage.damageTypeId)}`;
  if (word === undefined) return harm === undefined ? '' : `. Daño: ${harm}`;
  return harm === undefined ? `. ${word}` : `. ${word}: ${harm}`;
}

const against = (roll: CombatRoll, name: 'CA' | 'CD'): string =>
  roll.against === undefined ? '' : ` contra ${name} ${roll.against}`;

const about = (roll: CombatRoll): string => (roll.label === undefined ? '' : ` de ${roll.label}`);

function rollText(roll: CombatRoll): string {
  const { total } = roll;
  switch (roll.what) {
    case 'initiative':
      return `tira iniciativa (${roll.spec}): ${total}${roll.surprised === true ? ' (le pillan por sorpresa)' : ''}${crowd(roll.group)}`;
    case 'attack': {
      const target = roll.target === undefined ? '' : ` a ${called(roll.target)}`;
      const weapon = roll.label === undefined ? '' : ` con ${roll.label}`;
      return `ataca${target}${weapon}: ${total}${against(roll, 'CA')}${resultText(roll)}`;
    }
    case 'save':
      return `hace una salvación${about(roll)}: ${total}${against(roll, 'CD')}${resultText(roll)}`;
    case 'death_save':
      return `hace una salvación contra muerte: ${total}${resultText(roll)}`;
    case 'check':
      return `hace una prueba${about(roll)}: ${total}${against(roll, 'CD')}${resultText(roll)}`;
  }
}

function effectText(effect: CombatEffect): string {
  switch (effect.what) {
    case 'damage': {
      const amount = effect.amount === undefined ? '' : `${effect.amount} de `;
      const kind = effect.damageTypeId === undefined ? '' : ` ${damagePhrase(effect.damageTypeId)}`;
      return `recibe ${amount}daño${kind}`;
    }
    case 'heal':
      return effect.amount === undefined ? 'se cura' : `recupera ${effect.amount} PG`;
    case 'down':
      return 'cae';
    case 'dying':
      return 'cae inconsciente';
    case 'stable':
      return 'se estabiliza';
    case 'dead':
      return 'ha muerto';
    case 'condition_on':
      return effect.conditionId === undefined
        ? 'tiene una condición'
        : `tiene la condición «${conditionPhrase(effect.conditionId)}»`;
    case 'condition_off':
      return effect.conditionId === undefined
        ? 'se libra de una condición'
        : `se libra de la condición «${conditionPhrase(effect.conditionId)}»`;
    case 'action':
      return effect.actionId === undefined ? 'actúa' : actionPhrase(effect.actionId);
  }
}

/** What a combat line says and who it is about: nobody for a marker, whoever acts for the rest (null if unseen). */
export type CombatSpeech = { subject: Who | undefined; text: string };

/** The lines of a combat that are told in words: an area is only drawn. */
export type SpokenCombat = CombatMarker | CombatRoll | CombatEffect;

export function combatSpeech(content: SpokenCombat): CombatSpeech {
  switch (content.kind) {
    case 'combat':
      return { subject: undefined, text: markerText(content) };
    case 'combat_roll':
      return { subject: content.who, text: rollText(content) };
    case 'combat_effect':
      return { subject: content.who, text: effectText(content) };
  }
}
