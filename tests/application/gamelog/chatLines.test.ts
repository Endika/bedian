import { describe, expect, test } from 'vitest';
import {
  type ChatLine,
  mergeEvents,
  portraitInitial,
  portraitOf,
  toChatLines,
} from '../../../src/application/gamelog/chatLines';
import type { GameActor, GameEvent } from '../../../src/application/gamelog/GameEvent';

const ID = '10000000-0000-4000-8000-000000000001';
const ana: GameActor = { kind: 'person', userId: 'ana' };
const who = (actor: GameActor) => (actor.kind === 'person' ? 'Ana' : 'Máster');

const event = (seq: number, content: GameEvent['content'], actor: GameActor = ana): GameEvent => ({
  seq,
  actor,
  visibility: 'all',
  createdAt: `2027-01-01T00:00:0${seq}Z`,
  content,
});

describe('mergeEvents', () => {
  test('sorts by number, drops repeats and lets the new one win', () => {
    const a = event(1, { kind: 'message', style: 'ooc', text: 'a' });
    const b = event(2, { kind: 'message', style: 'ooc', text: 'b' });
    const b2 = event(2, { kind: 'message', style: 'ooc', text: 'b2' });
    expect(mergeEvents([b, a], [b2])).toStrictEqual([a, b2]);
  });
});

describe('toChatLines', () => {
  test('shows a speech event as speech of the token, not of whoever wrote it', () => {
    const speech = { kind: 'speech', tokenId: ID, name: 'Orco', text: 'Grr' } as const;
    expect(toChatLines([event(1, speech, { kind: 'ai_gm' })], () => 'Máster')).toStrictEqual([
      {
        seq: 1,
        who: 'Orco',
        createdAt: '2027-01-01T00:00:01Z',
        by: { actor: { kind: 'ai_gm' }, tokenId: ID },
        kind: 'speech',
        text: 'Grr',
      },
    ]);
  });

  test.each(['action'] as const)('shows a %s message as such', (style) => {
    expect(toChatLines([event(1, { kind: 'message', style, text: 'x' })], who)).toStrictEqual([
      {
        seq: 1,
        who: 'Ana',
        createdAt: '2027-01-01T00:00:01Z',
        by: { actor: ana },
        kind: style,
        text: 'x',
      },
    ]);
  });

  test('names the token a message was said through', () => {
    const [line] = toChatLines(
      [event(1, { kind: 'message', style: 'speech', text: 'x', tokenId: ID })],
      who,
    );
    expect(line?.by).toStrictEqual({ actor: ana, tokenId: ID });
  });

  test('calls a message by the token it was said through while the token is known', () => {
    const said = event(1, { kind: 'message', style: 'speech', text: 'x', tokenId: ID });
    const named = (id: string) => (id === ID ? 'Pipo Uno' : undefined);
    expect(toChatLines([said], who, {}, named)[0]?.who).toBe('Pipo Uno');
    expect(toChatLines([said], who, {}, () => undefined)[0]?.who).toBe('Ana');
    expect(toChatLines([said], who)[0]?.who).toBe('Ana');
  });

  test('keeps the name of the person for a message with no token, and asks nothing', () => {
    const asked: string[] = [];
    const said = event(1, { kind: 'message', style: 'speech', text: 'x' });
    const lines = toChatLines([said], who, {}, (id) => {
      asked.push(id);
      return 'Otro';
    });
    expect(lines[0]?.who).toBe('Ana');
    expect(asked).toStrictEqual([]);
  });

  test('shows a narration of the AI', () => {
    expect(
      toChatLines(
        [event(1, { kind: 'narration', text: 'Truena', speaker: null }, { kind: 'ai_gm' })],
        who,
      ),
    ).toStrictEqual([
      {
        seq: 1,
        who: 'Máster',
        createdAt: '2027-01-01T00:00:01Z',
        by: { actor: { kind: 'ai_gm' } },
        kind: 'narration',
        text: 'Truena',
      },
    ]);
  });

  test('shows an open roll with its result', () => {
    const open = {
      kind: 'roll',
      rollId: ID,
      spec: '1d20',
      purpose: 'Sigilo',
      sealed: false,
      total: 14,
      success: true,
    } as const;
    expect(toChatLines([event(1, open)], who)).toStrictEqual([
      {
        seq: 1,
        who: 'Ana',
        createdAt: '2027-01-01T00:00:01Z',
        by: { actor: ana },
        kind: 'roll',
        spec: '1d20',
        purpose: 'Sigilo',
        sealed: false,
        total: 14,
        success: true,
        revealedBy: null,
        private: false,
      },
    ]);
  });

  test('shows a sealed roll without a result', () => {
    const sealed = {
      kind: 'roll',
      rollId: ID,
      spec: '1d20',
      purpose: '',
      sealed: true,
      hidden: 'gm',
    } as const;
    expect(toChatLines([event(1, sealed)], who)).toStrictEqual([
      {
        seq: 1,
        who: 'Ana',
        createdAt: '2027-01-01T00:00:01Z',
        by: { actor: ana },
        kind: 'roll',
        spec: '1d20',
        purpose: '',
        sealed: true,
        rollId: ID,
        hidden: 'gm',
      },
    ]);
  });

  test('opens a sealed roll with its reveal and does not show the reveal apart', () => {
    const sealed = {
      kind: 'roll',
      rollId: ID,
      spec: '1d20',
      purpose: '',
      sealed: true,
      hidden: 'gm',
    } as const;
    const lines = toChatLines(
      [event(1, sealed), event(2, { kind: 'roll_revealed', rollId: ID, total: 7, success: false })],
      who,
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      kind: 'roll',
      sealed: false,
      total: 7,
      success: false,
      revealedBy: 'Ana',
      private: false,
    });
  });

  test('opens a sealed roll for a reader who may read its secret, as private to them', () => {
    const sealed = {
      kind: 'roll',
      rollId: ID,
      spec: '1d20',
      purpose: '',
      sealed: true,
      hidden: 'self',
    } as const;
    const [line] = toChatLines([event(1, sealed)], who, { [ID]: { total: 11, success: true } });
    expect(line).toMatchObject({
      kind: 'roll',
      sealed: false,
      total: 11,
      success: true,
      revealedBy: null,
      private: true,
    });
    const [other] = toChatLines([event(1, sealed)], who, {
      'someone-else': { total: 1, success: null },
    });
    expect(other).toMatchObject({ sealed: true, hidden: 'self' });
  });

  test('shows a reveal alone when its roll is not among the events', () => {
    expect(
      toChatLines([event(2, { kind: 'roll_revealed', rollId: ID, total: 7, success: null })], who),
    ).toStrictEqual([
      {
        seq: 2,
        who: 'Ana',
        createdAt: '2027-01-01T00:00:02Z',
        by: { actor: ana },
        kind: 'reveal',
        total: 7,
        success: null,
      },
    ]);
  });
});

describe('portraitInitial', () => {
  test.each([['   ', '?']])('is the first letter of %j: %j', (name, initial) => {
    expect(portraitInitial(name)).toBe(initial);
  });
});

describe('the lines of a session', () => {
  test.each([['end', 12]] as const)(
    'shows where it %s as a line of its own with its number',
    (step, number) => {
      const [line] = toChatLines([event(2, { kind: 'session', step, number })], who);
      expect(line).toStrictEqual({
        seq: 2,
        who: 'Ana',
        createdAt: '2027-01-01T00:00:02Z',
        by: { actor: ana },
        kind: 'session',
        step,
        number,
      });
    },
  );
});

describe('the line of the mode of the game master', () => {
  test('shows where the table changes who runs it, with the mode', () => {
    expect(
      toChatLines([event(2, { kind: 'map_wanted', placeId: 'p', companionIds: [] })], who),
    ).toStrictEqual([]);
    const [lost] = toChatLines([event(1, { kind: 'gm_lost', reason: 'out_of_budget' })], who);
    expect(lost).toMatchObject({ kind: 'gm_lost', seq: 1, text: expect.stringContaining('IA') });
    const [line] = toChatLines([event(2, { kind: 'gm_mode', mode: 'humano' })], who);
    expect(line).toStrictEqual({
      seq: 2,
      who: 'Ana',
      createdAt: '2027-01-01T00:00:02Z',
      by: { actor: ana },
      kind: 'gm_mode',
      mode: 'humano',
    });
  });
});

test('the line of an award says who got what', () => {
  const [line] = toChatLines(
    [event(2, { kind: 'award', who: ['Mara'], of: 'coins', what: 'po', amount: 50 })],
    who,
  );
  expect(line).toStrictEqual({
    seq: 2,
    who: 'Ana',
    createdAt: '2027-01-01T00:00:02Z',
    by: { actor: ana },
    kind: 'award',
    text: 'Mara recibe 50 po.',
  });
});

describe('the line of a long rest', () => {
  test('says the day that ended and what each person got', () => {
    const [line] = toChatLines(
      [
        event(2, {
          kind: 'rest',
          what: 'long',
          day: 3,
          interrupted: false,
          who: [
            { name: 'Ana', hp: 12, exhaustion: { from: 2, to: 1 }, wakes: false, die: null },
            { name: 'Bruno', hp: null, exhaustion: null, wakes: true, die: null },
          ],
        }),
      ],
      who,
    );
    expect(line).toStrictEqual({
      seq: 2,
      who: 'Ana',
      createdAt: '2027-01-01T00:00:02Z',
      by: { actor: ana },
      kind: 'rest',
      day: 3,
      days: 1,
      endsDay: true,
      text: 'Descanso largo del día 3. Ana recupera 12 PG, cansancio 2 → 1. Bruno se despierta con 1 PG.',
    });
  });
});

describe('the combat lines', () => {
  const ARIA = { tokenId: ID, name: 'Aria' };
  const FOE = { tokenId: '10000000-0000-4000-8000-000000000002', name: 'Goblin' };
  const COMBAT = '10000000-0000-4000-8000-000000000004';
  const TWIN = '10000000-0000-4000-8000-000000000003';
  const gm: GameActor = { kind: 'ai_gm' };

  const marker = (over: object) =>
    ({ kind: 'combat', combatId: COMBAT, step: 'start', round: 1, ...over }) as const;
  const rolled = (over: object) =>
    ({
      kind: 'combat_roll',
      rollId: 'r1',
      what: 'attack',
      who: FOE,
      spec: '1d20+4',
      total: 17,
      ...over,
    }) as const;
  const effect = (over: object) =>
    ({ kind: 'combat_effect', what: 'down', who: FOE, ...over }) as const;
  const textOf = (content: GameEvent['content']) =>
    (toChatLines([event(1, content, gm)], who)[0] as { text: string }).text;

  test('says nothing of an area, which is only drawn', () => {
    const area = { kind: 'combat_area', who: ARIA, shape: 'cone', cells: [1, 2] } as const;
    expect(toChatLines([event(1, area, gm)], who)).toStrictEqual([]);
  });

  test.each([
    [marker({ step: 'turn', who: FOE, group: 3 }), 'Turno de Goblin (3)'],
    [marker({ step: 'turn' }), 'Nuevo turno'],
    [marker({ step: 'end', reason: 'gm' }), 'Fin del combate'],
    [marker({ step: 'end', reason: 'no_foes' }), 'Fin del combate: no quedan enemigos'],
  ])('says a marker as %j: %s', (content, text) => {
    expect(toChatLines([event(1, content, gm)], who)).toStrictEqual([
      {
        seq: 1,
        who: 'Máster',
        createdAt: '2027-01-01T00:00:01Z',
        by: { actor: gm },
        kind: 'combat',
        subject: 'none',
        text,
        ...((content.step as string) === 'turn' && { gist: '' }),
      },
    ]);
  });

  test.each([
    [
      rolled({ what: 'initiative', spec: '2d20kl1+3', total: 8, surprised: true }),
      'tira iniciativa (2d20kl1+3): 8 (le pillan por sorpresa)',
    ],
    [
      rolled({ what: 'initiative', total: 8, group: 3 }),
      'tira iniciativa (1d20+4): 8 (grupo de 3)',
    ],
    [
      rolled({
        target: ARIA,
        label: 'Cimitarra',
        against: 15,
        outcome: 'hit',
        damage: { rollId: 'r2', spec: '1d6+2', total: 6, damageTypeId: 'slashing' },
      }),
      'ataca a Aria con Cimitarra: 17 contra CA 15. Impacta: 6 de daño cortante',
    ],
    [
      rolled({ damage: { rollId: 'r2', spec: '1d4', total: 3, damageTypeId: 'fire' } }),
      'ataca: 17. Daño: 3 de daño de fuego',
    ],
    [
      rolled({
        what: 'save',
        who: ARIA,
        total: 9,
        label: 'Destreza',
        against: 13,
        outcome: 'failure',
        damage: { rollId: 'r2', spec: '8d6', total: 14, damageTypeId: 'fire' },
      }),
      'hace una salvación de Destreza: 9 contra CD 13. Falla: 14 de daño de fuego',
    ],
    [
      rolled({ what: 'death_save', total: 12, against: 10, outcome: 'success' }),
      'hace una salvación contra muerte: 12. Supera',
    ],
    [
      rolled({ what: 'check', total: 14, label: 'Sigilo', against: 12, outcome: 'success' }),
      'hace una prueba de Sigilo: 14 contra CD 12. Supera',
    ],
    [rolled({ what: 'check', total: 14 }), 'hace una prueba: 14'],
  ])('says a roll as %j: %s', (content, text) => {
    expect(textOf(content)).toBe(text);
  });

  const harm = { rollId: 'r2', spec: '1d6', total: 6, damageTypeId: 'fire' };
  test.each([
    [{ what: 'initiative', total: 8 }, 'saca 8 de iniciativa'],
    [{ what: 'initiative', total: 8, surprised: true }, 'saca 8 de iniciativa (sorprendido)'],
    [{ target: ARIA, outcome: 'hit', damage: harm }, 'acierta a Aria: 6 de daño'],
    [{ target: null, outcome: 'crit', damage: harm }, 'hace un crítico a Desconocido: 6 de daño'],
    [{ target: ARIA, outcome: 'miss' }, 'falla a Aria'],
    [{ outcome: 'miss' }, 'falla'],
    [{ target: ARIA, damage: harm }, 'ataca a Aria: 17: 6 de daño'],
    [
      { what: 'save', label: 'Destreza', outcome: 'failure', damage: harm },
      'falla una salvación de Destreza: 6 de daño',
    ],
    [{ what: 'save', outcome: 'success', damage: harm }, 'supera una salvación: 6 de daño'],
    [{ what: 'death_save', outcome: 'success' }, 'supera una salvación contra muerte'],
    [
      { what: 'check', label: 'Sigilo', damage: harm },
      'saca 17 en una prueba de Sigilo: 6 de daño',
    ],
  ])('comes to the gist of a roll as %j: %s', (over, gist) => {
    expect(toChatLines([event(1, rolled(over), gm)], who)).toMatchObject([{ gist }]);
  });

  test('the gist of an effect is all of it', () => {
    expect(toChatLines([event(1, effect({ what: 'dead' }), gm)], who)).toMatchObject([
      { text: 'ha muerto', gist: 'ha muerto' },
    ]);
  });

  test.each([
    ['damage', { amount: 6 }, 'recibe 6 de daño'],
    ['heal', { amount: 7 }, 'recupera 7 PG'],
    ['heal', {}, 'se cura'],
    ['dying', {}, 'cae inconsciente'],
    ['stable', {}, 'se estabiliza'],
    ['dead', {}, 'ha muerto'],
    ['condition_on', {}, 'tiene una condición'],
    ['condition_off', { conditionId: 'prone' }, 'se libra de la condición «derribado»'],
    ['condition_off', {}, 'se libra de una condición'],
    ['condition_on', { conditionId: 'surrendered' }, 'se rinde'],
    ['condition_off', { conditionId: 'surrendered' }, 'vuelve a la lucha'],
    ['condition_on', { conditionId: 'raging' }, 'entra en furia'],
    ['condition_off', { conditionId: 'raging' }, 'sale de su furia'],
    ['condition_on', { conditionId: 'innate-sorcery' }, 'desata su Hechicería innata'],
    ['condition_off', { conditionId: 'innate-sorcery' }, 'deja de desatar su Hechicería innata'],
    ['condition_on', { conditionId: 'concentrating' }, 'se concentra en un conjuro'],
    ['condition_off', { conditionId: 'concentrating' }, 'deja de concentrarse'],
    ['action', {}, 'actúa'],
  ])('says a %s effect with %j as: %s', (what, rest, text) => {
    expect(textOf(effect({ what, ...rest }))).toBe(text);
  });

  test.each([['acid', 'ácido']])('names the damage %s as %s', (id, phrase) => {
    expect(textOf(effect({ what: 'damage', damageTypeId: id }))).toBe(`recibe daño ${phrase}`);
  });

  test.each([['blinded', 'cegado']])('names the condition %s as %s', (id, phrase) => {
    expect(textOf(effect({ what: 'condition_on', conditionId: id }))).toBe(
      `tiene la condición «${phrase}»`,
    );
  });

  test.each([
    ['dash', 'esprinta'],
    ['second-wind', 'toma aliento'],
    ['action-surge', 'usa Acción súbita y recupera su acción'],
    ['rage', 'entra en furia'],
    ['bonus-dash', 'esprinta con su acción adicional'],
    ['bonus-disengage', 'se destraba con su acción adicional'],
    ['patient-defense', 'usa Defensa paciente: esquiva y se destraba'],
    ['step-of-the-wind', 'usa Paso del viento: esprinta y se destraba'],
    ['bardic-inspiration', 'da un dado de Inspiración bárdica'],
    ['channel-divinity', 'canaliza divinidad'],
    ['wild-shape', 'usa Forma salvaje'],
    ['innate-sorcery', 'desata su Hechicería innata'],
    ['lay-on-hands', 'impone las manos'],
    ['cure-poison', 'impone las manos para quitar un veneno'],
    ['bonus-strike', 'da un golpe con su acción adicional'],
    ['flurry-of-blows', 'lanza una Ráfaga de golpes'],
    ['flurry-strike', 'da otro golpe de la ráfaga'],
    ['breath-cone', 'exhala su aliento en un cono'],
    ['breath-line', 'exhala su aliento en una línea'],
    ['draconic-flight', 'despliega unas alas espectrales'],
    ['stonecunning', 'siente las vibraciones de la piedra'],
    ['large-form', 'crece hasta un tamaño Grande'],
    ['clouds-jaunt', 'se teletransporta como un gigante de las nubes'],
    ['fires-burn', 'añade a su golpe la Abrasión del fuego'],
    ['frosts-chill', 'añade a su golpe el Frío de la escarcha'],
    ['hills-tumble', 'añade a su golpe la Caída de las colinas'],
    ['relentless-endurance', 'aguanta en pie con 1 punto de golpe por su Aguante incansable'],
    ['adrenaline-rush', 'usa Descarga de adrenalina: esprinta y gana puntos de golpe temporales'],
    [
      'reckless-attack',
      'ataca de forma temeraria: tiene ventaja con la Fuerza, y quien le ataque también',
    ],
  ])('names the action %s as %s', (id, phrase) => {
    expect(textOf(effect({ what: 'action', actionId: id }))).toBe(phrase);
  });

  test('signs a line of a creature seen with its name and the token, to give it the colour of the token', () => {
    expect(toChatLines([event(1, rolled({ who: FOE }), gm)], who)).toStrictEqual([
      {
        seq: 1,
        who: 'Goblin',
        createdAt: '2027-01-01T00:00:01Z',
        by: { actor: gm, tokenId: FOE.tokenId },
        kind: 'combat',
        subject: 'seen',
        text: 'ataca: 17',
        gist: 'ataca: 17',
      },
    ]);
  });

  test('signs a line of a creature not seen as Desconocido, with no token and in the gold of the master', () => {
    expect(toChatLines([event(1, rolled({ who: null }), ana)], who)).toStrictEqual([
      {
        seq: 1,
        who: 'Desconocido',
        createdAt: '2027-01-01T00:00:01Z',
        by: { actor: { kind: 'ai_gm' } },
        kind: 'combat',
        subject: 'unseen',
        text: 'ataca: 17',
        gist: 'ataca: 17',
      },
    ]);
  });

  describe('two versions of one line', () => {
    const truth = (seq: number, over: Partial<GameEvent> = {}): GameEvent => ({
      ...event(seq, rolled({ who: FOE, label: 'Garras', against: 15, twin: TWIN }), gm),
      visibility: 'gm',
      ...over,
    });
    const party = (seq: number): GameEvent => ({
      ...event(seq, rolled({ who: null, twin: TWIN }), gm),
      visibility: 'all',
    });
    const seqs = (lines: readonly { seq: number }[]) => lines.map((line) => line.seq);

    test('shows the one of the master to the master looking from the master place', () => {
      expect(seqs(toChatLines([truth(1), party(2)], who, {}, undefined, true))).toStrictEqual([1]);
    });

    test('shows the line of the party to a player, who never has the other one', () => {
      expect(seqs(toChatLines([party(2)], who))).toStrictEqual([2]);
      expect(seqs(toChatLines([party(2)], who, {}, undefined, true))).toStrictEqual([2]);
    });

    test('tells one pair from another', () => {
      const other = '10000000-0000-4000-8000-000000000005';
      const otherParty: GameEvent = {
        ...event(4, rolled({ who: null, twin: other }), gm),
        visibility: 'all',
      };
      expect(
        seqs(toChatLines([truth(1), party(2), otherParty], who, {}, undefined, true)),
      ).toStrictEqual([1, 4]);
    });

    test('keeps what the party was told nothing of for the master place, with no twin to say so', () => {
      const plain = event(5, rolled({ who: FOE }), gm);
      const hidden: GameEvent = { ...event(6, rolled({}), gm), visibility: 'gm' };
      expect(seqs(toChatLines([plain, hidden], who, {}, undefined, true))).toStrictEqual([5, 6]);
      expect(seqs(toChatLines([plain, hidden], who))).toStrictEqual([5]);
    });
  });

  test('stands for a creature not seen with a question mark, and for the others with their initial', () => {
    const [unseen, seen, marker2] = toChatLines(
      [
        event(1, rolled({ who: null }), gm),
        event(2, rolled({ who: FOE }), gm),
        event(3, marker({}), gm),
      ],
      who,
    );
    expect(portraitOf(unseen as ChatLine)).toBe('?');
    expect(portraitOf(seen as ChatLine)).toBe('G');
    expect(portraitOf(marker2 as ChatLine)).toBe('M');
  });
});
