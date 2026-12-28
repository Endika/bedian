// Generated from src/application/gamelog/combatLines.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  CONCENTRATING,
  INNATE_SORCERY,
  RAGING,
  SURRENDERED,
} from '../../domain/board/tokenConditions.ts';
import type { CombatEffect, CombatMarker, CombatRoll, Who } from './combatEvents.ts';
import { actionPhrase, conditionPhrase, damagePhrase, OUTCOME_WORDS } from './combatLabels.ts';

export const UNKNOWN_NAME = 'Desconocido';

/** Unseen is «Desconocido». */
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
      if (effect.conditionId === SURRENDERED) return 'se rinde';
      if (effect.conditionId === RAGING) return 'entra en furia';
      if (effect.conditionId === INNATE_SORCERY) return 'desata su Hechicería innata';
      if (effect.conditionId === CONCENTRATING) return 'se concentra en un conjuro';
      return effect.conditionId === undefined
        ? 'tiene una condición'
        : `tiene la condición «${conditionPhrase(effect.conditionId)}»`;
    case 'condition_off':
      if (effect.conditionId === SURRENDERED) return 'vuelve a la lucha';
      if (effect.conditionId === RAGING) return 'sale de su furia';
      if (effect.conditionId === INNATE_SORCERY) return 'deja de desatar su Hechicería innata';
      if (effect.conditionId === CONCENTRATING) return 'deja de concentrarse';
      return effect.conditionId === undefined
        ? 'se libra de una condición'
        : `se libra de la condición «${conditionPhrase(effect.conditionId)}»`;
    case 'action':
      return effect.actionId === undefined ? 'actúa' : actionPhrase(effect.actionId);
  }
}

const on = (roll: CombatRoll): string =>
  roll.target === undefined ? '' : ` a ${called(roll.target)}`;

const harmGist = (roll: CombatRoll): string =>
  roll.damage === undefined ? '' : `: ${roll.damage.total} de daño`;

function rollGist(roll: CombatRoll): string {
  const { total, outcome } = roll;
  switch (roll.what) {
    case 'initiative':
      return `saca ${total} de iniciativa${roll.surprised === true ? ' (sorprendido)' : ''}`;
    case 'attack':
      if (outcome === 'hit') return `acierta${on(roll)}${harmGist(roll)}`;
      if (outcome === 'crit') return `hace un crítico${on(roll)}${harmGist(roll)}`;
      return outcome === 'miss'
        ? `falla${on(roll)}`
        : `ataca${on(roll)}: ${total}${harmGist(roll)}`;
    default: {
      const trial =
        roll.what === 'check'
          ? `una prueba${about(roll)}`
          : roll.what === 'save'
            ? `una salvación${about(roll)}`
            : 'una salvación contra muerte';
      if (outcome === 'success') return `supera ${trial}${harmGist(roll)}`;
      return outcome === 'failure'
        ? `falla ${trial}${harmGist(roll)}`
        : `saca ${total} en ${trial}${harmGist(roll)}`;
    }
  }
}

/** `who` is nobody for a marker; null if unseen. */
export type CombatSpeech = {
  subject: Who | undefined;
  text: string;
  /** Folded line text: nothing for turn changes; undefined when told on its own. */
  gist?: string;
};

/** An area is only drawn. */
export type SpokenCombat = CombatMarker | CombatRoll | CombatEffect;

export function combatSpeech(content: SpokenCombat): CombatSpeech {
  switch (content.kind) {
    case 'combat':
      return {
        subject: undefined,
        text: markerText(content),
        ...(content.step === 'turn' && { gist: '' }),
      };
    case 'combat_roll':
      return { subject: content.who, text: rollText(content), gist: rollGist(content) };
    case 'combat_effect': {
      const text = effectText(content);
      return { subject: content.who, text, gist: text };
    }
  }
}
