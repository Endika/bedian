import { describe, expect, test } from 'vitest';
import type { CombatError } from '../../../src/application/combat/CombatGateway';
import {
  ACTION_LABELS,
  allyAsk,
  combatErrorText,
  currentEntry,
  entryName,
  pickTarget,
} from '../../../src/application/combat/combatTexts';
import { combatView, entry } from '../../fakes/fakeCombatGateway';

test('choosing a target names the attack, and an ally is asked for twice by its name', () => {
  expect(pickTarget('Arco corto')).toBe('Elige el objetivo de «Arco corto»');
  expect(allyAsk('Aria')).toBe(
    '«Aria» es de tu bando. Vuelve a elegir para atacar de todos modos.',
  );
});

describe('the name of a slot', () => {
  test('is its label', () => {
    expect(entryName(entry({ label: 'Aria' }))).toBe('Aria');
  });

  test('is «Desconocido» for one the viewer does not see', () => {
    expect(entryName(entry({ label: null, count: 0 }))).toBe('Desconocido');
  });
});

describe('the current slot', () => {
  test('is the one that has the turn', () => {
    const view = combatView([entry({ position: 1 }), entry({ position: 2, current: true })]);
    expect(currentEntry(view)?.position).toBe(2);
  });

  test('is none when nobody has it', () => {
    expect(currentEntry(combatView([entry()]))).toBeNull();
  });
});

describe('the text of an error', () => {
  const ALL: Record<CombatError, string> = {
    invalid_request: 'No se ha entendido la petición. Recarga la página e inténtalo otra vez.',
    campaign_not_found: 'No se encuentra esta partida.',
    forbidden: 'Solo quien lleva el máster puede hacerlo.',
    player_not_found: 'Esa persona ya no está en la mesa.',
    not_your_turn: 'No es tu turno.',
    board_not_found: 'El tablero ya no existe.',
    token_not_found: 'Alguna de las fichas ya no está en el tablero.',
    no_combat: 'No hay ningún combate en marcha.',
    combat_running: 'Ya hay un combate en marcha.',
    not_active_board: 'El combate solo puede empezar en el tablero que está en la mesa.',
    conflict: 'El combate ha cambiado mientras tanto. Inténtalo otra vez.',
    cannot_act: 'Esta criatura no puede actuar ahora.',
    unknown_attack: 'Esta criatura no tiene ese ataque. Mira su hoja y elige otro.',
    target_not_found: 'Ese objetivo ya no está a la vista.',
    invalid_target: 'Ese objetivo no vale: ya está caído, eres tú o no se puede atacar.',
    out_of_range: 'El objetivo queda fuera de alcance.',
    no_line_of_sight: 'Algo se interpone entre las dos criaturas: no hay línea de visión.',
    nothing_left: 'Ya no te queda eso en este turno.',
    not_prone: 'Esta criatura ya está de pie.',
    unknown_feature: 'Esta criatura no tiene ese rasgo.',
    no_uses_left: 'No quedan usos: vuelven al descansar.',
    action_left: 'Todavía te queda la acción: gástala antes.',
    already_active: 'Ya lo tiene en marcha.',
    not_poisoned: 'Esa criatura no está envenenada.',
    too_big: 'Esa criatura es demasiado grande para agarrarla, derribarla o empujarla.',
    at_full_health: 'No le falta ningún punto de golpe.',
    turn_moved:
      'El turno ha pasado mientras tanto: no se ha hecho nada. Mira el combate y vuelve a intentarlo.',
    token_down: 'Alguna de las fichas está caída y no puede combatir.',
    no_foes: 'Hace falta al menos un enemigo en pie para empezar el combate.',
    too_many_groups: 'Hay demasiados grupos distintos de criaturas. Quita alguna ficha.',
    rate_limited: 'Demasiadas peticiones seguidas. Espera un momento.',
    unavailable: 'El combate no está disponible ahora mismo.',
    network: 'No hay conexión. Inténtalo otra vez.',
    unknown: 'No se ha podido. Inténtalo otra vez.',
  };

  test.each(Object.entries(ALL))('%s is said in Spanish', (code, text) => {
    expect(combatErrorText(code as CombatError)).toBe(text);
  });
});

test('the features of the classes have the name of their button', () => {
  expect(ACTION_LABELS).toMatchObject({
    'second-wind': 'Tomar aliento',
    'action-surge': 'Acción súbita',
    rage: 'Furia',
    'bonus-dash': 'Esprintar (adicional)',
    'bonus-disengage': 'Destrabarse (adicional)',
    'patient-defense': 'Defensa paciente',
    'step-of-the-wind': 'Paso del viento',
    'bardic-inspiration': 'Inspiración bárdica',
    'channel-divinity': 'Canalizar divinidad',
    'wild-shape': 'Forma salvaje',
    'innate-sorcery': 'Hechicería innata',
    'reckless-attack': 'Ataque temerario',
    'lay-on-hands': 'Imponer las manos',
    'cure-poison': 'Quitar veneno',
    'bonus-strike': 'Golpe adicional',
    'flurry-of-blows': 'Ráfaga de golpes',
    'flurry-strike': 'Otro golpe',
    'breath-cone': 'Aliento en cono',
    'breath-line': 'Aliento en línea',
    'draconic-flight': 'Vuelo dracónico',
    stonecunning: 'Afinidad con la piedra',
    'large-form': 'Forma grande',
    'clouds-jaunt': 'Excursión de las nubes',
    'fires-burn': 'Abrasión del fuego',
    'frosts-chill': 'Frío de la escarcha',
    'hills-tumble': 'Caída de las colinas',
    'adrenaline-rush': 'Descarga de adrenalina',
  });
});
