import { describe, expect, test } from 'vitest';
import { describeCall, describeReport, speakerOf } from '../../../src/application/ai/proposalText';

const names = { t1: 'Mara' };

describe('describeCall', () => {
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
  });

  test('says the conditions, the stabilising and the rolls of a creature', () => {
    expect(say('set_condition', { tokenId: 't1', conditionId: 'prone', on: true })).toBe(
      'Poner la condición «prone» a Mara',
    );
    expect(say('set_condition', { tokenId: 't1', conditionId: 'prone', on: false })).toBe(
      'Quitar la condición «prone» de Mara',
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
    expect(say('take_action', { tokenId: 't1', action: 'dodge' })).toBe(
      'Mara usa su turno para esquivar',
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
    expect(describeCall({ id: 'c', name: 'grant_xp', args: {} }, names)).toBe(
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

  test('says how a rest came out', () => {
    expect(describeReport({ id: 'c', name: 'rest', ok: true, data: { day: 2 } })).toBe(
      'El grupo ha descansado.',
    );
    const refused = (code: string) =>
      describeReport({ id: 'c', name: 'rest', ok: false, code, data: {} });
    expect(refused('combat_running')).toBe('No se pudo descansar: hay un combate en marcha.');
    expect(refused('nobody_to_rest')).toBe(
      'No se pudo descansar: no hay nadie que pueda descansar.',
    );
    expect(refused('someone_is_dying')).toBe(
      'No se pudo descansar: alguien se está muriendo y primero hay que estabilizarlo.',
    );
    expect(refused('day_moved')).toBe('No se pudo descansar: el día ha cambiado mientras tanto.');
    expect(refused('would_die')).toBe(
      'No se pudo descansar: alguien podría morir de agotamiento, y eso solo se decide desde «Descansar».',
    );
  });
});

describe('describeReport of a fight', () => {
  const done = (name: string) => describeReport({ id: 'c', name, ok: true, data: {} });
  const failed = (name: string, code: string) =>
    describeReport({ id: 'c', name, ok: false, code, data: {} });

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

  test('says what could not be done and why', () => {
    expect(
      [
        ['apply_damage', 'already_dead'],
        ['heal', 'at_full_health'],
        ['set_condition', 'unknown_condition'],
        ['stabilize', 'not_dying'],
        ['creature_roll', 'token_not_found'],
        ['attack', 'out_of_range'],
        ['force_save', 'target_not_found'],
        ['take_action', 'nothing_left'],
        ['start_combat', 'no_foes'],
        ['end_combat', 'no_combat'],
        ['attack', 'turn_moved'],
        ['attack', 'not_your_turn'],
        ['set_condition', 'no_change'],
        ['apply_damage', 'no_hit_points'],
        ['apply_damage', 'invalid_target'],
        ['apply_damage', 'conflict'],
      ].map(([name, code]) => failed(name as string, code as string)),
    ).toStrictEqual([
      'No se pudo aplicar el daño: ya ha muerto.',
      'No se pudo curar: ya tiene todos sus puntos de vida.',
      'No se pudo cambiar la condición: esa condición no existe en estas reglas.',
      'No se pudo estabilizar: no está muriendo.',
      'No se pudo hacer la tirada: esa ficha ya no está.',
      'No se pudo hacer el ataque: el objetivo está fuera de alcance.',
      'No se pudieron hacer las tiradas de salvación: el objetivo ya no está.',
      'No se pudo hacer la acción: ya no le queda nada de ese turno.',
      'No se pudo iniciar el combate: no hay nadie enfrente.',
      'No se pudo terminar el combate: no hay un combate en marcha.',
      'No se pudo hacer el ataque: el turno ya ha pasado.',
      'No se pudo hacer el ataque: esa criatura no tiene el turno.',
      'No se pudo cambiar la condición: ya estaba así.',
      'No se pudo aplicar el daño: no tiene puntos de vida.',
      'No se pudo aplicar el daño: esa ficha no se puede cambiar.',
      'No se pudo aplicar el daño: la mesa ha cambiado mientras tanto.',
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
      'No se pudo llevar al grupo: ese lugar no tiene mapa.',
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
