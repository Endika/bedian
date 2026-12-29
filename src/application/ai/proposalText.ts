import { SURRENDERED } from '../../domain/board/tokenConditions';
import { restIntro } from '../rest/restTexts';
import type { GmToolReport } from './GmGateway';
import type { NarrationBlock } from './narration';
import type { ProposedCall } from './proposals';

type Names = Readonly<Record<string, string>>;

const SOMEONE = 'alguien';
const SOMETHING = 'una ficha';

const text = (value: unknown) =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : '';

const ACTIONS: Readonly<Record<string, string>> = {
  dash: 'esprintar',
  disengage: 'destrabarse',
  dodge: 'esquivar',
  stand: 'levantarse',
  grapple: 'agarrar a su rival',
  'knock-down': 'derribar a su rival',
  push: 'apartar a su rival de un empujón',
  other: 'gastar la acción',
  'second-wind': 'tomar aliento',
  'action-surge': 'usar Acción súbita',
  rage: 'entrar en furia',
  'bonus-dash': 'esprintar con la acción adicional',
  'bonus-disengage': 'destrabarse con la acción adicional',
  'patient-defense': 'usar Defensa paciente',
  'step-of-the-wind': 'usar Paso del viento',
  'bardic-inspiration': 'dar Inspiración bárdica',
  'channel-divinity': 'canalizar divinidad',
  'wild-shape': 'usar Forma salvaje',
  'innate-sorcery': 'desatar su Hechicería innata',
  'reckless-attack': 'atacar de forma temeraria',
  'lay-on-hands': 'imponer las manos',
  'cure-poison': 'quitar un veneno con sus manos',
  'bonus-strike': 'dar un golpe adicional',
  'flurry-of-blows': 'lanzar una Ráfaga de golpes',
  'flurry-strike': 'dar otro golpe de la ráfaga',
  'breath-cone': 'exhalar su aliento en un cono',
  'breath-line': 'exhalar su aliento en una línea',
  'draconic-flight': 'desplegar sus alas dracónicas',
  stonecunning: 'sentir las vibraciones de la piedra',
  'large-form': 'crecer hasta un tamaño Grande',
  'clouds-jaunt': 'teletransportarse con Excursión de las nubes',
  'fires-burn': 'añadir a su golpe la Abrasión del fuego',
  'frosts-chill': 'añadir a su golpe el Frío de la escarcha',
  'hills-tumble': 'añadir a su golpe la Caída de las colinas',
  'adrenaline-rush': 'usar Descarga de adrenalina',
};

const nameOf = (id: unknown, names: Names) => names[text(id)] ?? SOMETHING;

const namesList = (ids: unknown, names: Names) =>
  Array.isArray(ids) && ids.length > 0 ? ids.map((id) => nameOf(id, names)).join(', ') : 'nadie';

function describeFight(call: ProposedCall, names: Names): string | null {
  const { args } = call;
  switch (call.name) {
    case 'apply_damage': {
      const type = text(args.damageType);
      return `Infligir ${text(args.dice ?? args.amount)} puntos de daño${type === '' ? '' : ` de tipo ${type}`} a ${nameOf(args.tokenId, names)}`;
    }
    case 'heal':
      return `Curar ${text(args.dice ?? args.amount)} puntos de vida a ${nameOf(args.tokenId, names)}`;
    case 'set_condition':
      if (args.conditionId === SURRENDERED) {
        return `${args.on === true ? 'Dar por rendido' : 'Devolver a la lucha'} a ${nameOf(args.tokenId, names)}`;
      }
      return `${args.on === true ? 'Poner' : 'Quitar'} la condición «${text(args.conditionId)}» ${args.on === true ? 'a' : 'de'} ${nameOf(args.tokenId, names)}`;
    case 'stabilize':
      return `Estabilizar a ${nameOf(args.tokenId, names)}`;
    case 'creature_roll': {
      const secret = args.visibility === 'gm' ? ', en secreto' : '';
      return `Tirar ${text(args.dice)} por ${nameOf(args.tokenId, names)} para «${text(args.reason)}»${secret}`;
    }
    case 'attack': {
      const how = text(args.entry) || text(args.weaponId);
      return `${nameOf(args.tokenId, names)} ataca a ${nameOf(args.targetId, names)}${how === '' ? '' : ` con «${how}»`}`;
    }
    case 'force_save': {
      const how = text(args.entry);
      return `${nameOf(args.tokenId, names)} obliga a ${namesList(args.targetIds, names)} a una tirada de salvación${how === '' ? '' : ` por «${how}»`}`;
    }
    case 'heal_with_feature': {
      const whom = args.targetId === undefined ? '' : ` a ${nameOf(args.targetId, names)}`;
      return `${nameOf(args.tokenId, names)} va a ${ACTIONS[text(args.action)] ?? 'curar'}${whom}`;
    }
    case 'take_action':
      return `${nameOf(args.tokenId, names)} usa su turno para ${ACTIONS[text(args.action)] ?? 'actuar'}`;
    case 'start_combat':
      return `Empezar un combate con ${namesList(args.tokenIds, names)}`;
    case 'end_combat':
      return 'Terminar el combate';
    default:
      return null;
  }
}

const NIGHTS = { long: 'con un descanso largo cada noche', sleepless: 'sin dormir' } as const;

function describeRest({ args }: ProposedCall): string {
  const { kind } = args;
  const interrupted = args.interrupted === true;
  const days = typeof args.days === 'number' ? args.days : 1;
  if (kind === 'sleepless' || days > 1) {
    const rest = kind === 'sleepless' ? 'sleepless' : 'long';
    const time = days === 1 ? 'un día' : `${days} días`;
    return `Dejar que pase${days === 1 ? '' : 'n'} ${time} ${NIGHTS[rest]}. ${restIntro(rest, interrupted, days)}`;
  }
  const rest = kind === 'short' ? 'short' : 'long';
  return `Dejar que el grupo haga un descanso ${rest === 'short' ? 'corto' : 'largo'}${interrupted ? ' interrumpido' : ''}. ${restIntro(rest, interrupted, 1)}`;
}

/** All the item does: nobody can take it back once the player has it. */
function describeHomebrew({ args }: ProposedCall, names: Names): string {
  const damage = [
    `+${text(args.damageDice)} de daño`,
    args.damageType === undefined ? '' : ` de tipo «${text(args.damageType)}»`,
    args.damageAgainst === undefined ? '' : ` contra «${text(args.damageAgainst)}»`,
  ].join('');
  const does = [
    args.attackBonus === undefined ? null : `+${text(args.attackBonus)} al ataque y al daño`,
    args.damageDice === undefined ? null : damage,
    args.armorBonus === undefined ? null : `+${text(args.armorBonus)} a la clase de armadura`,
    args.healingDice === undefined ? null : `cura ${text(args.healingDice)}`,
    args.resistance === undefined ? null : `resistencia a «${text(args.resistance)}»`,
    args.advantageSkill === undefined ? null : `ventaja en «${text(args.advantageSkill)}»`,
    args.advantageSave === undefined
      ? null
      : `ventaja en las salvaciones de «${text(args.advantageSave)}»`,
    args.words === undefined ? null : `«${text(args.words)}»`,
    args.inReturn === undefined ? null : `a cambio, «${text(args.inReturn)}»`,
  ].filter((part) => part !== null);
  const uses =
    args.uses === 'daily'
      ? ' Una vez al día.'
      : args.uses === 'charges'
        ? ` Cargas: ${text(args.charges ?? 1)}.`
        : '';
  const kind = args.madeFrom === 'spell' ? 'el conjuro ' : '';
  return `Crear ${kind}«${text(args.name)}» para ${names[text(args.characterId)] ?? SOMEONE}: ${does.join('; ')}.${uses}`;
}

function describeAward({ name, args }: ProposedCall, names: Names): string | null {
  const who = names[text(args.characterId)] ?? SOMEONE;
  const thing = `«${text(args.name ?? args.itemId)}»${args.quantity === undefined ? '' : ` (×${text(args.quantity)})`}`;
  switch (name) {
    case 'give_item':
      return `Dar ${thing} a ${who}`;
    case 'take_item':
      return `Quitar ${thing} a ${who}`;
    case 'change_coins': {
      const amount = Number(args.amount);
      const coins = `${Math.abs(amount)} monedas («${text(args.currency)}»)`;
      return amount < 0 ? `Cobrar ${coins} a ${who}` : `Dar ${coins} a ${who}`;
    }
    case 'cast_spell':
      return `${who} lanza «${text(args.spellId)}»`;
    case 'end_concentration':
      return `${who} deja de concentrarse en su conjuro`;
    case 'lasting_effect':
      return `«${text(args.name)}» sigue haciendo efecto en cada turno`;
    case 'recover_magic':
      return `${who} recupera parte de su magia`;
    case 'use_sorcery_points':
      return `${who} usa sus puntos de hechicería`;
    default:
      return null;
  }
}

export function describeCall(call: ProposedCall, names: Names): string {
  const { args } = call;
  if (call.name === 'move_token') {
    const who = names[text(args.tokenId)] ?? SOMETHING;
    const others = args.withIds === undefined ? '' : `, con ${namesList(args.withIds, names)}`;
    if (args.near !== undefined)
      return `Mover a ${who} junto a ${names[text(args.near)] ?? SOMETHING}${others}`;
    const cell = `(${text(args.x)}, ${text(args.y)})`;
    return args.free === true
      ? `Recolocar a ${who} en la casilla ${cell}, sin tener en cuenta muros ni distancia`
      : `Mover a ${who} a la casilla ${cell}${others}`;
  }
  if (call.name === 'search') return `Buscar con ${nameOf(args.tokenId, names)}`;
  if (call.name === 'reveal') return `Mostrar al grupo a ${nameOf(args.tokenId, names)}`;
  if (call.name === 'break_wall') {
    return `Abrir un boquete entre las casillas (${text(args.x)}, ${text(args.y)}) y (${text(args.toX)}, ${text(args.toY)})`;
  }
  if (call.name === 'touch') {
    return `Tocar con ${nameOf(args.tokenId, names)} lo que hay en la casilla (${text(args.x)}, ${text(args.y)})`;
  }
  if (call.name === 'spawn_token') return `Poner en el mapa a «${text(args.label)}»`;
  if (call.name === 'request_roll') {
    const reason = text(args.reason);
    const secret = args.visibility === 'gm' ? ', en secreto' : '';
    return `Tirar ${text(args.dice)}${reason === '' ? '' : ` para «${reason}»`}${secret}`;
  }
  const fight = describeFight(call, names);
  if (fight !== null) return fight;
  if (call.name === 'go_to_place') return 'Llevar al grupo a otro lugar de la campaña';
  if (call.name === 'give_homebrew') return describeHomebrew(call, names);
  if (call.name === 'rest') return describeRest(call);
  const award = describeAward(call, names);
  if (award !== null) return award;
  return 'Una acción que todavía no se puede hacer en la mesa';
}

export function speakerOf(block: NarrationBlock, names: Names): string {
  return block.kind === 'speech' ? (names[block.speakerId] ?? SOMEONE) : 'Narración';
}

const DONE: Readonly<Record<string, string>> = {
  move_token: 'Ficha movida.',
  search: 'Búsqueda hecha.',
  reveal: 'El grupo ya ve la ficha.',
  break_wall: 'Boquete abierto.',
  touch: 'Hecho.',
  spawn_token: 'Ficha puesta en el mapa.',
  request_roll: 'Tirada hecha.',
  go_to_place: 'El grupo ha llegado al nuevo lugar.',
  apply_damage: 'Daño aplicado.',
  heal: 'Curación aplicada.',
  set_condition: 'Condición cambiada.',
  stabilize: 'Criatura estabilizada.',
  creature_roll: 'Tirada hecha.',
  attack: 'Ataque hecho.',
  force_save: 'Tiradas de salvación hechas.',
  take_action: 'Acción hecha.',
  heal_with_feature: 'Hecho, y apuntado el uso.',
  start_combat: 'Combate iniciado.',
  end_combat: 'Combate terminado.',
  rest: 'El grupo ha descansado.',
  give_homebrew: 'Creación entregada: espera en la ficha, en «Creaciones».',
  give_item: 'Entregado: ya está en su ficha.',
  take_item: 'Quitado de su ficha.',
  change_coins: 'Monedas cambiadas en su ficha.',
  cast_spell: 'Conjuro lanzado.',
  end_concentration: 'Concentración terminada.',
  lasting_effect: 'Efecto del conjuro apuntado.',
  recover_magic: 'Magia recuperada en su ficha.',
  use_sorcery_points: 'Puntos de hechicería usados.',
};

const NOT_DONE: Readonly<Record<string, string>> = {
  move_token: 'No se pudo mover la ficha',
  search: 'No se pudo buscar',
  reveal: 'No se pudo mostrar la ficha',
  break_wall: 'No se pudo abrir el boquete',
  touch: 'No se pudo tocar',
  spawn_token: 'No se pudo poner la ficha',
  request_roll: 'No se pudo hacer la tirada',
  go_to_place: 'No se pudo llevar al grupo',
  apply_damage: 'No se pudo aplicar el daño',
  heal: 'No se pudo curar',
  set_condition: 'No se pudo cambiar la condición',
  stabilize: 'No se pudo estabilizar',
  creature_roll: 'No se pudo hacer la tirada',
  attack: 'No se pudo hacer el ataque',
  force_save: 'No se pudieron hacer las tiradas de salvación',
  take_action: 'No se pudo hacer la acción',
  heal_with_feature: 'No se pudo curar',
  start_combat: 'No se pudo iniciar el combate',
  end_combat: 'No se pudo terminar el combate',
  rest: 'No se pudo descansar',
  give_homebrew: 'No se pudo entregar la creación',
  give_item: 'No se pudo entregar',
  take_item: 'No se pudo quitar',
  change_coins: 'No se pudieron cambiar las monedas',
  cast_spell: 'No se pudo lanzar el conjuro',
  end_concentration: 'No se pudo terminar la concentración',
  lasting_effect: 'No se pudo apuntar el efecto del conjuro',
  recover_magic: 'No se pudo recuperar la magia',
  use_sorcery_points: 'No se pudieron usar los puntos de hechicería',
};

const REASONS: Readonly<Record<string, string>> = {
  move_refused: 'el movimiento no está permitido',
  move_blocked: 'algo se interpone en el camino',
  no_route: 'no hay camino hasta esa casilla',
  door_locked: 'hay una puerta cerrada con llave en el camino',
  already_there: 'ya está en esa casilla',
  near_itself: 'una ficha no puede ponerse junto a sí misma',
  near_not_found: 'la ficha de destino ya no está',
  no_route_near: 'no hay camino hasta un sitio libre junto a esa ficha',
  place_not_found: 'ese lugar ya no está en la campaña',
  place_has_no_map: 'ese lugar no tiene mapa todavía: elígelo arriba, en el aviso de la mesa',
  already_here: 'el grupo ya está en ese lugar',
  stopped_on_the_way: 'algo ha detenido al grupo antes de salir',
  stale_version: 'la mesa ha cambiado mientras tanto',
  token_not_found: 'esa ficha ya no está',
  already_on_board: 'ya hay alguien con ese nombre en el mapa',
  creature_not_found: 'esa criatura no existe en estas reglas',
  foe_needs_creature: 'falta decir qué criatura es',
  no_wall: 'no hay nada que romper entre esas casillas',
  out_of_reach: 'no está al lado de esa casilla',
  no_room: 'no hay sitio libre',
  board_full: 'no caben más fichas en el mapa',
  board_not_found: 'ese tablero ya no está',
  rate_limited: 'se han hecho demasiadas tiradas seguidas',
  no_combat: 'no hay un combate en marcha',
  turn_moved: 'el turno ya ha pasado',
  not_your_turn: 'esa criatura no tiene el turno',
  nothing_left: 'ya no le queda nada de ese turno',
  cannot_act: 'esa ficha no está en condiciones de actuar',
  out_of_range: 'el objetivo está fuera de alcance',
  target_not_found: 'el objetivo ya no está',
  at_full_health: 'ya tiene todos sus puntos de vida',
  already_dead: 'ya ha muerto',
  not_dying: 'no está muriendo',
  no_change: 'ya estaba así',
  unknown_condition: 'esa condición no existe en estas reglas',
  no_hit_points: 'no tiene puntos de vida',
  invalid_target: 'esa ficha no se puede cambiar',
  conflict: 'la mesa ha cambiado mientras tanto',
  character_not_found: 'ese personaje no juega en esta mesa',
  unknown_id: 'nombra algo que no existe en estas reglas',
  incomplete_item: 'al objeto le falta algo',
  breaks_the_rules: 'es demasiado para el nivel del personaje',
  too_many_gifts: 'el personaje tiene demasiadas cosas por coger',
  not_enough_coins: 'no le llega el dinero',
  not_concentrating: 'no se concentra en ningún conjuro',
  no_slots_left: 'no le quedan espacios de ese nivel',
  spell_not_ready: 'no tiene ese conjuro preparado',
  armor_blocks: 'no sabe lanzar conjuros con esa armadura',
  nobody_there: 'ahí no hay nadie a quien alcanzar',
  friends_there: 'alcanzaría a alguien del grupo',
  no_line_of_sight: 'algo se interpone hasta el objetivo',
  no_uses_left: 'no le quedan usos hasta que descanse',
  not_poisoned: 'no tiene ningún veneno',
  unknown_feature: 'no sabe hacer eso',
  no_recovery: 'no puede hasta un descanso largo',
  nothing_to_recover: 'no ha gastado nada que pueda recuperar',
  no_sorcery: 'no tiene puntos de hechicería',
  unknown_option: 'no sabe hacer eso',
  not_enough_points: 'no le quedan puntos de hechicería',
  points_full: 'ya tiene todos sus puntos',
  slot_not_spent: 'no ha gastado ningún espacio de ese nivel',
  not_carried: 'no lleva tantos',
  bag_full: 'no puede llevar más',
  no_foes: 'no hay nadie enfrente',
  combat_running: 'hay un combate en marcha',
  nobody_to_rest: 'no hay nadie que pueda descansar',
  someone_is_dying: 'alguien se está muriendo y primero hay que estabilizarlo',
  day_moved: 'el día ha cambiado mientras tanto',
  would_die: 'alguien podría morir de agotamiento, y eso solo se decide desde «Descansar»',
};

export function describeReport(report: GmToolReport): string {
  const name = String(report.name);
  if (report.ok) return DONE[name] ?? 'Acción hecha.';
  return `${NOT_DONE[name] ?? 'No se pudo hacer una acción'}: ${REASONS[report.code] ?? 'algo ha fallado'}.`;
}
