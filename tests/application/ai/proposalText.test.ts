import { describe, expect, test } from 'vitest';
import { GM_PROPOSABLE_TOOLS } from '../../../src/application/ai/gmTools';
import { describeCall, describeReport, speakerOf } from '../../../src/application/ai/proposalText';

const names = { t1: 'Mara' };

test('has words of its own for all the copilot may propose', () => {
  const unknown = { id: 'c', name: 'nothing_known', args: {} };
  for (const { name } of GM_PROPOSABLE_TOOLS) {
    expect(describeCall({ ...unknown, name }, {}), name).not.toBe(describeCall(unknown, {}));
    const refused = (tool: string) =>
      describeReport({ name: tool, ok: false, code: 'conflict' } as never);
    expect(refused(name), name).not.toBe(refused('nothing_known'));
  }
});

describe('describeCall', () => {
  test('says who comes into sight', () => {
    const hole = { x: 3, y: 4, toX: 5, toY: 4 };
    expect(describeCall({ id: 'c', name: 'break_wall', args: hole }, names)).toBe(
      'Abrir un boquete entre las casillas (3, 4) y (5, 4)',
    );
    expect(describeReport({ name: 'break_wall', ok: true } as never)).toBe('Boquete abierto.');
    expect(describeReport({ name: 'break_wall', ok: false, code: 'no_wall' } as never)).toBe(
      'No se pudo abrir el boquete: no hay nada que romper entre esas casillas.',
    );
    expect(
      describeCall({ id: 'c', name: 'touch', args: { tokenId: 't1', x: 3, y: 4 } }, names),
    ).toBe('Tocar con Mara lo que hay en la casilla (3, 4)');
    expect(describeReport({ name: 'touch', ok: true } as never)).toBe('Hecho.');
    expect(describeReport({ name: 'touch', ok: false, code: 'out_of_reach' } as never)).toBe(
      'No se pudo tocar: no está al lado de esa casilla.',
    );
    expect(describeCall({ id: 'c', name: 'reveal', args: { tokenId: 't1' } }, names)).toBe(
      'Mostrar al grupo a Mara',
    );
    expect(describeReport({ name: 'reveal', ok: true } as never)).toBe('El grupo ya ve la ficha.');
    expect(describeReport({ name: 'reveal', ok: false, code: 'conflict' } as never)).toBe(
      'No se pudo mostrar la ficha: la mesa ha cambiado mientras tanto.',
    );
  });

  test('says who is put on the map, and why not', () => {
    expect(describeCall({ id: 'c', name: 'spawn_token', args: { label: 'Rufo' } }, names)).toBe(
      'Poner en el mapa a «Rufo»',
    );
    expect(describeReport({ name: 'spawn_token', ok: true } as never)).toBe(
      'Ficha puesta en el mapa.',
    );
    const refused = (code: string) =>
      describeReport({ name: 'spawn_token', ok: false, code } as never);
    expect(refused('already_on_board')).toBe(
      'No se pudo poner la ficha: ya hay alguien con ese nombre en el mapa.',
    );
    expect(refused('creature_not_found')).toBe(
      'No se pudo poner la ficha: esa criatura no existe en estas reglas.',
    );
    expect(refused('foe_needs_creature')).toBe(
      'No se pudo poner la ficha: falta decir qué criatura es.',
    );
    expect(refused('no_room')).toBe('No se pudo poner la ficha: no hay sitio libre.');
    expect(refused('board_full')).toBe(
      'No se pudo poner la ficha: no caben más fichas en el mapa.',
    );
  });

  test('says who moves and where', () => {
    expect(
      describeCall({ id: 'c', name: 'move_token', args: { tokenId: 't1', x: 3, y: 4 } }, names),
    ).toBe('Mover a Mara a la casilla (3, 4)');
    expect(
      describeCall({ id: 'c', name: 'move_token', args: { tokenId: 'zz', x: 0, y: 0 } }, names),
    ).toBe('Mover a una ficha a la casilla (0, 0)');
  });

  test('says when a token is put on a cell with no regard for walls or distance', () => {
    expect(
      describeCall(
        { id: 'c', name: 'move_token', args: { tokenId: 't1', x: 3, y: 4, free: true } },
        names,
      ),
    ).toBe('Recolocar a Mara en la casilla (3, 4), sin tener en cuenta muros ni distancia');
    expect(
      describeCall(
        { id: 'c', name: 'move_token', args: { tokenId: 't1', x: 3, y: 4, free: false } },
        names,
      ),
    ).toBe('Mover a Mara a la casilla (3, 4)');
  });

  test('says who stands beside whom, with a placeholder for a token it does not know', () => {
    const beside = (tokenId: string, near: string) =>
      describeCall(
        { id: 'c', name: 'move_token', args: { tokenId, near } },
        { ...names, t2: 'Sarcófago' },
      );
    expect(beside('t1', 't2')).toBe('Mover a Mara junto a Sarcófago');
    expect(beside('zz', 'yy')).toBe('Mover a una ficha junto a una ficha');
    const withOthers = (where: object) =>
      describeCall(
        { id: 'c1', name: 'move_token', args: { tokenId: 't1', withIds: ['t2'], ...where } },
        { t1: 'Mara', t2: 'Orco', p1: 'altar' },
      );
    expect(withOthers({ near: 'p1' })).toBe('Mover a Mara junto a altar, con Orco');
    expect(withOthers({ x: 3, y: 4 })).toBe('Mover a Mara a la casilla (3, 4), con Orco');
  });

  test('says all that an item the AI makes does, asks for and lasts', () => {
    const made = (args: Record<string, string | number>) =>
      describeCall(
        { id: 'c', name: 'give_homebrew', args: { characterId: 'k1', name: 'Colmillo', ...args } },
        { k1: 'Kaela' },
      );
    expect(made({ attackBonus: 1, uses: 'daily' })).toBe(
      'Crear «Colmillo» para Kaela: +1 al ataque y al daño. Una vez al día.',
    );
    expect(made({ madeFrom: 'spell', words: 'Hiela' })).toBe(
      'Crear el conjuro «Colmillo» para Kaela: «Hiela».',
    );
    expect(made({ damageDice: '1d6' })).toBe('Crear «Colmillo» para Kaela: +1d6 de daño.');
    expect(
      made({
        damageDice: '1d6',
        damageType: 'fire',
        damageAgainst: 'dragon',
        armorBonus: 1,
        healingDice: '1d8',
        resistance: 'cold',
        advantageSkill: 'stealth',
        advantageSave: 'dex',
        words: 'Brilla',
        inReturn: 'Pesa',
        uses: 'charges',
        charges: 3,
      }),
    ).toBe(
      'Crear «Colmillo» para Kaela: +1d6 de daño de tipo «fire» contra «dragon»; +1 a la clase de armadura; cura 1d8; resistencia a «cold»; ventaja en «stealth»; ventaja en las salvaciones de «dex»; «Brilla»; a cambio, «Pesa». Cargas: 3.',
    );
    expect(made({ characterId: 'zz', armorBonus: 1, uses: 'charges' })).toBe(
      'Crear «Colmillo» para alguien: +1 a la clase de armadura. Cargas: 1.',
    );
  });

  test('says the party goes to another place', () => {
    expect(describeCall({ id: 'c', name: 'go_to_place', args: { placeId: 'p' } }, names)).toBe(
      'Llevar al grupo a otro lugar de la campaña',
    );
  });

  test('says what is rolled, why, and whether it is in secret', () => {
    expect(
      describeCall(
        { id: 'c', name: 'request_roll', args: { dice: '1d20+5', reason: 'Oír' } },
        names,
      ),
    ).toBe('Tirar 1d20+5 para «Oír»');
    expect(
      describeCall(
        { id: 'c', name: 'request_roll', args: { dice: '1d6', reason: '', visibility: 'gm' } },
        names,
      ),
    ).toBe('Tirar 1d6, en secreto');
    expect(describeCall({ id: 'c', name: 'request_roll', args: { dice: '1d6' } }, names)).toBe(
      'Tirar 1d6',
    );
  });

  const say = (name: string, args: Record<string, string | number | boolean | string[]>) =>
    describeCall({ id: 'c', name, args }, { ...names, t2: 'Orco' });

  test('says the damage and the healing, with its type when it has one', () => {
    expect(say('apply_damage', { tokenId: 't2', amount: 7, damageType: 'fire' })).toBe(
      'Infligir 7 puntos de daño de tipo fire a Orco',
    );
    expect(say('apply_damage', { tokenId: 'zz', amount: 7 })).toBe(
      'Infligir 7 puntos de daño a una ficha',
    );
    expect(say('heal', { tokenId: 't1', amount: 4 })).toBe('Curar 4 puntos de vida a Mara');
    expect(say('heal', { tokenId: 't1', dice: '2d8+3' })).toBe('Curar 2d8+3 puntos de vida a Mara');
    expect(say('apply_damage', { tokenId: 't2', dice: '1d6' })).toContain('Infligir 1d6 puntos');
  });

  test('says the conditions, the stabilising and the rolls of a creature', () => {
    expect(say('set_condition', { tokenId: 't1', conditionId: 'prone', on: true })).toBe(
      'Poner la condición «prone» a Mara',
    );
    expect(say('set_condition', { tokenId: 't1', conditionId: 'prone', on: false })).toBe(
      'Quitar la condición «prone» de Mara',
    );
    expect(say('set_condition', { tokenId: 't2', conditionId: 'surrendered', on: true })).toBe(
      'Dar por rendido a Orco',
    );
    expect(say('set_condition', { tokenId: 't2', conditionId: 'surrendered', on: false })).toBe(
      'Devolver a la lucha a Orco',
    );
    expect(say('stabilize', { tokenId: 't1' })).toBe('Estabilizar a Mara');
    expect(say('creature_roll', { tokenId: 't2', dice: '1d20+3', reason: 'Sigilo' })).toBe(
      'Tirar 1d20+3 por Orco para «Sigilo»',
    );
    expect(
      say('creature_roll', { tokenId: 't2', dice: '1d20', reason: 'Sigilo', visibility: 'gm' }),
    ).toBe('Tirar 1d20 por Orco para «Sigilo», en secreto');
  });

  test('says who attacks whom and with what, and who has to save', () => {
    expect(say('attack', { tokenId: 't2', targetId: 't1', entry: 'Garras' })).toBe(
      'Orco ataca a Mara con «Garras»',
    );
    expect(say('attack', { tokenId: 't2', targetId: 't1', weaponId: 'espada' })).toBe(
      'Orco ataca a Mara con «espada»',
    );
    expect(say('attack', { tokenId: 't2', targetId: 't1', bonus: 5 })).toBe('Orco ataca a Mara');
    expect(say('force_save', { tokenId: 't2', targetIds: ['t1', 'zz'], entry: 'Aliento' })).toBe(
      'Orco obliga a Mara, una ficha a una tirada de salvación por «Aliento»',
    );
    expect(say('force_save', { tokenId: 't2', targetIds: [], abilityId: 'dex', dc: 12 })).toBe(
      'Orco obliga a nadie a una tirada de salvación',
    );
    expect(say('force_save', { tokenId: 't2', targetIds: 'x' as never, dc: 12 })).toBe(
      'Orco obliga a nadie a una tirada de salvación',
    );
  });

  test('says the actions and the start and end of a combat', () => {
    expect(
      ['dash', 'disengage', 'stand'].map((action) => say('take_action', { tokenId: 't1', action })),
    ).toStrictEqual([
      'Mara usa su turno para esprintar',
      'Mara usa su turno para destrabarse',
      'Mara usa su turno para levantarse',
    ]);
    const hands = { tokenId: 't1', action: 'lay-on-hands' };
    expect(say('heal_with_feature', hands)).toBe('Mara va a imponer las manos');
    expect(say('heal_with_feature', { ...hands, targetId: 't1' })).toBe(
      'Mara va a imponer las manos a Mara',
    );
    expect(say('heal_with_feature', { tokenId: 't1', action: 'x' })).toBe('Mara va a curar');
    expect(say('take_action', { tokenId: 't1', action: 'dodge' })).toBe(
      'Mara usa su turno para esquivar',
    );
    expect(
      ['second-wind', 'action-surge'].map((action) =>
        say('take_action', { tokenId: 't1', action }),
      ),
    ).toStrictEqual([
      'Mara usa su turno para tomar aliento',
      'Mara usa su turno para usar Acción súbita',
    ]);
    const features = {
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
    for (const [action, text] of Object.entries(features)) {
      expect(say('take_action', { tokenId: 't1', action })).toBe(`Mara usa su turno para ${text}`);
    }
    expect(say('take_action', { tokenId: 't1', action: 'other' })).toBe(
      'Mara usa su turno para gastar la acción',
    );
    expect(say('take_action', { tokenId: 't1', action: 'fly' })).toBe(
      'Mara usa su turno para actuar',
    );
    expect(say('start_combat', { tokenIds: ['t1', 't2'] })).toBe(
      'Empezar un combate con Mara, Orco',
    );
    expect(say('end_combat', {})).toBe('Terminar el combate');
  });

  test('says that any other action cannot be done yet', () => {
    expect(describeCall({ id: 'c', name: 'sing', args: {} }, names)).toBe(
      'Una acción que todavía no se puede hacer en la mesa',
    );
  });
});

describe('speakerOf', () => {
  test('is the narration for a narration and the name of whoever speaks', () => {
    expect(speakerOf({ kind: 'narration', text: 'x' }, names)).toBe('Narración');
    expect(speakerOf({ kind: 'speech', speakerId: 't1', text: 'x' }, names)).toBe('Mara');
    expect(speakerOf({ kind: 'speech', speakerId: 'zz', text: 'x' }, names)).toBe('alguien');
  });
});

describe('describeCall of a rest', () => {
  const rest = (args: Record<string, string | boolean | number>) =>
    describeCall({ id: 'c', name: 'rest', args }, names);

  test('says in words how many days a journey takes and how its nights go', () => {
    expect(rest({ kind: 'long', days: 3 })).toBe(
      'Dejar que pasen 3 días con un descanso largo cada noche. Pasan varios días seguidos, cada uno con su noche de descanso largo. Se hace todo de una vez o no se hace nada, y el viaje se para el día antes de que alguien pudiera morir de agotamiento.',
    );
    expect(rest({ kind: 'sleepless', days: 2 })).toBe(
      'Dejar que pasen 2 días sin dormir. Pasan varios días seguidos sin dormir: nadie recupera nada, y quien participa tira cada noche una salvación de Constitución contra el cansancio si la mesa la pide. Se hace todo de una vez o no se hace nada, y el viaje se para el día antes de que alguien pudiera morir de agotamiento.',
    );
    expect(rest({ kind: 'sleepless' })).toBe(
      'Dejar que pase un día sin dormir. Una noche sin dormir cierra el día sin descanso: nadie recupera nada. La comida y el agua del día se cuentan si la mesa las cuenta, y quien participa tira una salvación de Constitución contra el cansancio si la mesa la pide. Con un combate en marcha no se puede.',
    );
  });

  test('reads a journey of one day as a night', () => {
    expect(rest({ kind: 'long', days: 1 })).toBe(rest({ kind: 'long' }));
  });

  test('says in words what each kind of rest does', () => {
    expect(rest({ kind: 'long' })).toBe(
      'Dejar que el grupo haga un descanso largo. Se cierra el día con un descanso largo: quien descansa recupera los puntos de golpe y los dados de golpe gastados, pierde los puntos de golpe temporales y baja un nivel de cansancio. Con un combate en marcha no se puede.',
    );
    expect(rest({ kind: 'short' })).toBe(
      'Dejar que el grupo haga un descanso corto. Un descanso corto dura una hora y no cambia el día. Al terminarlo, quien descansa puede gastar dados de golpe, de uno en uno, y ver cada tirada. Con un combate en marcha no se puede.',
    );
  });

  test('says when something interrupts it', () => {
    expect(rest({ kind: 'long', interrupted: true })).toBe(
      'Dejar que el grupo haga un descanso largo interrumpido. Interrumpido, el descanso largo vale como uno corto: el día no cambia y quien descansa puede gastar dados de golpe.',
    );
    expect(rest({ kind: 'short', interrupted: true })).toBe(
      'Dejar que el grupo haga un descanso corto interrumpido. Un descanso corto interrumpido no da nada.',
    );
    expect(rest({ kind: 'short', interrupted: false })).not.toContain('interrumpido');
  });

  test('reads a kind it does not know as the long one, which asks the most of the game master', () => {
    expect(rest({ kind: 'restless' })).toContain('descanso largo');
  });
});

describe('describeReport of a fight', () => {
  const done = (name: string) => describeReport({ id: 'c', name, ok: true, data: {} });

  test('says what was done', () => {
    expect(
      [
        'apply_damage',
        'heal',
        'set_condition',
        'stabilize',
        'creature_roll',
        'attack',
        'force_save',
        'take_action',
        'start_combat',
        'end_combat',
      ].map(done),
    ).toStrictEqual([
      'Daño aplicado.',
      'Curación aplicada.',
      'Condición cambiada.',
      'Criatura estabilizada.',
      'Tirada hecha.',
      'Ataque hecho.',
      'Tiradas de salvación hechas.',
      'Acción hecha.',
      'Combate iniciado.',
      'Combate terminado.',
    ]);
  });
});

describe('describeReport', () => {
  test('says what was done', () => {
    expect(describeReport({ id: 'c', name: 'move_token', ok: true, data: {} })).toBe(
      'Ficha movida.',
    );
    expect(describeReport({ id: 'c', name: 'request_roll', ok: true, data: {} })).toBe(
      'Tirada hecha.',
    );
    expect(describeReport({ id: 'c', name: 'go_to_place', ok: true, data: {} })).toBe(
      'El grupo ha llegado al nuevo lugar.',
    );
    expect(describeReport({ id: 'c', name: null, ok: true, data: {} })).toBe('Acción hecha.');
  });

  test('says why it could not, with a reason when the code is known', () => {
    expect(
      describeReport({ id: 'c', name: 'move_token', ok: false, code: 'no_route', data: {} }),
    ).toBe('No se pudo mover la ficha: no hay camino hasta esa casilla.');
    const refused = (code: string) =>
      describeReport({ id: 'c', name: 'go_to_place', ok: false, code, data: {} });
    expect(refused('place_has_no_map')).toBe(
      'No se pudo llevar al grupo: ese lugar no tiene mapa todavía: elígelo arriba, en el aviso de la mesa.',
    );
    expect(refused('place_not_found')).toBe(
      'No se pudo llevar al grupo: ese lugar ya no está en la campaña.',
    );
    expect(refused('already_here')).toBe(
      'No se pudo llevar al grupo: el grupo ya está en ese lugar.',
    );
    const stuck = (code: string) =>
      describeReport({ id: 'c', name: 'move_token', ok: false, code, data: {} });
    expect(stuck('near_itself')).toBe(
      'No se pudo mover la ficha: una ficha no puede ponerse junto a sí misma.',
    );
    expect(stuck('near_not_found')).toBe(
      'No se pudo mover la ficha: la ficha de destino ya no está.',
    );
    expect(stuck('no_route_near')).toBe(
      'No se pudo mover la ficha: no hay camino hasta un sitio libre junto a esa ficha.',
    );
    expect(
      describeReport({ id: 'c', name: 'request_roll', ok: false, code: 'rate_limited', data: {} }),
    ).toBe('No se pudo hacer la tirada: se han hecho demasiadas tiradas seguidas.');
    expect(describeReport({ id: 'c', name: null, ok: false, code: 'invalid_call', data: {} })).toBe(
      'No se pudo hacer una acción: algo ha fallado.',
    );
  });
});

describe('a search', () => {
  test('is told as who looks, and by what was done and why it was not', () => {
    expect(describeCall({ id: 'c', name: 'search', args: { tokenId: 't1' } }, names)).toBe(
      'Buscar con Mara',
    );
    expect(describeCall({ id: 'c', name: 'search', args: { tokenId: 'zz' } }, names)).toBe(
      'Buscar con una ficha',
    );
    expect(describeReport({ id: 'c', name: 'search', ok: true, data: {} })).toBe('Búsqueda hecha.');
    expect(
      describeReport({ id: 'c', name: 'search', ok: false, code: 'cannot_act', data: {} }),
    ).toBe('No se pudo buscar: esa ficha no está en condiciones de actuar.');
  });
});

describe('what goes in or out of a bag', () => {
  const says = (name: string, args: Record<string, string | number>) =>
    describeCall({ id: 'c', name, args: { characterId: 'k1', ...args } }, { k1: 'Kaela' });

  test('says what, how many and whose', () => {
    expect(says('give_item', { name: 'Llave de bronce' })).toBe('Dar «Llave de bronce» a Kaela');
    expect(says('give_item', { itemId: 'rope', quantity: 2 })).toBe('Dar «rope» (×2) a Kaela');
    expect(says('take_item', { itemId: 'rope' })).toBe('Quitar «rope» a Kaela');
    expect(says('change_coins', { currency: 'gp', amount: 50 })).toBe(
      'Dar 50 monedas («gp») a Kaela',
    );
    expect(says('change_coins', { currency: 'gp', amount: 0 })).toBe(
      'Dar 0 monedas («gp») a Kaela',
    );
    expect(says('change_coins', { currency: 'gp', amount: -4 })).toBe(
      'Cobrar 4 monedas («gp») a Kaela',
    );
    expect(says('give_item', { characterId: 'k2', name: 'Llave' })).toBe('Dar «Llave» a alguien');
  });

  test('says whether it was done and why not', () => {
    const report = (name: string, code?: string) =>
      describeReport(
        code === undefined
          ? { id: 'c', name, ok: true, data: {} }
          : { id: 'c', name, ok: false, code, data: {} },
      );
    expect(
      [
        'give_item',
        'take_item',
        'change_coins',
        'cast_spell',
        'end_concentration',
        'lasting_effect',
        'recover_magic',
        'use_sorcery_points',
      ].map((name) => report(name)),
    ).toStrictEqual([
      'Entregado: ya está en su ficha.',
      'Quitado de su ficha.',
      'Monedas cambiadas en su ficha.',
      'Conjuro lanzado.',
      'Concentración terminada.',
      'Efecto del conjuro apuntado.',
      'Magia recuperada en su ficha.',
      'Puntos de hechicería usados.',
    ]);
    expect(says('cast_spell', { spellId: 'fireball' })).toBe('Kaela lanza «fireball»');
    expect(says('end_concentration', {})).toBe('Kaela deja de concentrarse en su conjuro');
    expect(says('lasting_effect', { name: 'Muro de fuego' })).toBe(
      '«Muro de fuego» sigue haciendo efecto en cada turno',
    );
    expect(report('lasting_effect', 'not_concentrating')).toBe(
      'No se pudo apuntar el efecto del conjuro: no se concentra en ningún conjuro.',
    );
    expect(report('heal_with_feature')).toBe('Hecho, y apuntado el uso.');
    expect(report('heal_with_feature', 'no_uses_left')).toBe(
      'No se pudo curar: no le quedan usos hasta que descanse.',
    );
    expect(report('heal_with_feature', 'not_poisoned')).toBe(
      'No se pudo curar: no tiene ningún veneno.',
    );
    expect(report('heal_with_feature', 'unknown_feature')).toBe(
      'No se pudo curar: no sabe hacer eso.',
    );
    expect(says('recover_magic', {})).toBe('Kaela recupera parte de su magia');
    expect(says('use_sorcery_points', {})).toBe('Kaela usa sus puntos de hechicería');
    expect(report('end_concentration', 'not_concentrating')).toBe(
      'No se pudo terminar la concentración: no se concentra en ningún conjuro.',
    );
    expect(report('recover_magic', 'no_recovery')).toBe(
      'No se pudo recuperar la magia: no puede hasta un descanso largo.',
    );
    expect(report('use_sorcery_points', 'not_enough_points')).toBe(
      'No se pudieron usar los puntos de hechicería: no le quedan puntos de hechicería.',
    );
    expect(report('give_item', 'bag_full')).toBe('No se pudo entregar: no puede llevar más.');
    expect(report('take_item', 'not_carried')).toBe('No se pudo quitar: no lleva tantos.');
    expect(report('change_coins', 'not_enough_coins')).toBe(
      'No se pudieron cambiar las monedas: no le llega el dinero.',
    );
  });
});
