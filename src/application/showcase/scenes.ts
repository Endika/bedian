import { cellCode } from '../../domain/board/areaCells';
import { creatureStockName } from '../../domain/board/creaturePortrait';
import type { MapToken } from '../../domain/board/GridMap';
import type { CombatContent, CombatRoll, Signature } from '../gamelog/combatEvents';
import type { Scene } from './script';
import { stageOf } from './stage';

type Placed = Pick<MapToken, 'id' | 'label' | 'x' | 'y'>;

const BASE = {
  size: 1,
  category: 'medium',
  monsterId: null,
  ownerId: null,
  hidden: false,
} as const;

const hero = (placed: Placed, portrait: string): MapToken => ({
  ...BASE,
  ...placed,
  kind: 'player',
  side: 'party',
  defaultPortrait: portrait,
});

const creature = (
  placed: Placed,
  monsterId: string,
  rest: Pick<MapToken, 'kind' | 'side' | 'hidden'>,
): MapToken => ({
  ...BASE,
  ...placed,
  ...rest,
  monsterId,
  defaultPortrait: creatureStockName(monsterId),
});

const naira: Signature = { tokenId: 'naira', name: 'Naira' };
const brom: Signature = { tokenId: 'brom', name: 'Brom' };
const archer: Signature = { tokenId: 'skeleton-archer', name: 'Esqueleto' };
const swordsman: Signature = { tokenId: 'skeleton-swordsman', name: 'Esqueleto' };

type Blow = {
  rollId: string;
  by: Signature;
  target: Signature;
  range: 'melee' | 'ranged';
  natural: number;
  total: number;
  outcome: 'hit' | 'crit';
  damage: { spec: string; total: number; damageTypeId: string };
};

const attack = ({ by, damage, rollId, ...blow }: Blow): CombatRoll => ({
  kind: 'combat_roll',
  what: 'attack',
  spec: '1d20',
  who: by,
  rollId,
  damageTypeId: damage.damageTypeId,
  damage: { ...damage, rollId: `${rollId}d` },
  ...blow,
});

const down = (who: Signature, by: Signature): CombatContent => ({
  kind: 'combat_effect',
  what: 'down',
  who,
  by,
});

const FOE = { kind: 'monster', side: 'foe', hidden: true } as const;

const crypt: Scene = {
  id: 'crypt',
  name: 'Combate',
  map: stageOf({
    width: 9,
    height: 6,
    rooms: [
      { x: 0, y: 1, width: 3, height: 4, material: 'cobble' },
      { x: 3, y: 0, width: 6, height: 6, material: 'cave' },
    ],
    ambience: [{ kind: 'mist', intensity: 2, x: 3, y: 0, width: 6, height: 6 }],
    doors: [
      [
        { x: 2, y: 2 },
        { x: 3, y: 2 },
      ],
    ],
    props: [
      { propId: 'altar', x: 5, y: 0, rotation: 0 },
      { propId: 'sarcophagus', x: 8, y: 4, rotation: 0 },
      { propId: 'sarcophagus', x: 5, y: 4, rotation: 0 },
      { propId: 'rubble', x: 2, y: 4, rotation: 0 },
    ],
    lights: [
      { x: 0, y: 1, brightFeet: 10, dimFeet: 10, color: '#ffb347', flicker: 'torch' },
      { x: 4, y: 0, brightFeet: 10, dimFeet: 15, color: '#ffe08a', flicker: 'torch' },
    ],
    tokens: [
      hero({ id: 'brom', label: 'Brom', x: 1, y: 2 }, 'enano-m-combatiente'),
      hero({ id: 'naira', label: 'Naira', x: 0, y: 2 }, 'elfo-f-explorador'),
      hero({ id: 'sela', label: 'Sela', x: 0, y: 3 }, 'humano-f-sagrado'),
      creature({ id: 'skeleton-archer', label: 'Esqueleto', x: 7, y: 2 }, 'skeleton', FOE),
      creature({ id: 'skeleton-swordsman', label: 'Esqueleto', x: 7, y: 4 }, 'skeleton', FOE),
    ],
  }),
  beats: [
    {
      line: { kind: 'master', text: 'La puerta de la cripta está entornada. Dentro huele a cera.' },
    },
    {
      open: [
        { x: 2, y: 2 },
        { x: 3, y: 2 },
      ],
      line: {
        kind: 'master',
        text: 'Cede con un quejido. Al fondo, una vela arde sola en el altar.',
      },
    },
    {
      walk: {
        who: 'brom',
        path: [
          { x: 2, y: 2 },
          { x: 3, y: 2 },
          { x: 4, y: 2 },
        ],
      },
      line: {
        kind: 'voice',
        by: 'brom',
        text: 'Quietos. Ahí se mueve algo.',
        tag: 'Percepción pasiva 14 · Sin tirar',
      },
    },
    {
      reveal: ['skeleton-archer', 'skeleton-swordsman'],
      line: { kind: 'master', text: 'Dos esqueletos se levantan de entre el polvo.' },
    },
    {
      walk: {
        who: 'naira',
        path: [
          { x: 1, y: 2 },
          { x: 2, y: 2 },
          { x: 3, y: 3 },
        ],
      },
      line: {
        kind: 'check',
        by: 'naira',
        text: 'Naira dispara su arco: 20 natural.',
        natural: 20,
        verdict: '¡Crítico! 17 de daño.',
      },
      fight: [
        attack({
          rollId: 'a1',
          by: naira,
          target: archer,
          range: 'ranged',
          natural: 20,
          total: 25,
          outcome: 'crit',
          damage: { spec: '2d8+3', total: 17, damageTypeId: 'piercing' },
        }),
        down(archer, naira),
      ],
      falls: 'skeleton-archer',
    },
    {
      walk: {
        who: 'skeleton-swordsman',
        path: [
          { x: 6, y: 3 },
          { x: 5, y: 2 },
        ],
      },
      line: {
        kind: 'check',
        by: 'skeleton-swordsman',
        text: 'El esqueleto ataca a Brom: d20 (15) + 5 = 20 contra CA 18.',
        natural: 15,
        verdict: 'Le hace 6 de daño.',
        tag: '15 + 5 = 20 · Impacta',
      },
      fight: [
        attack({
          rollId: 'a2',
          by: swordsman,
          target: brom,
          range: 'melee',
          natural: 15,
          total: 20,
          outcome: 'hit',
          damage: { spec: '1d6+3', total: 6, damageTypeId: 'piercing' },
        }),
      ],
    },
    {
      walk: {
        who: 'sela',
        path: [
          { x: 1, y: 3 },
          { x: 2, y: 2 },
          { x: 3, y: 2 },
        ],
      },
      line: { kind: 'voice', by: 'sela', text: '¡Aguanta, Brom! Curar heridas.' },
      fight: [
        {
          kind: 'combat_effect',
          what: 'heal',
          who: brom,
          by: { tokenId: 'sela', name: 'Sela' },
          amount: 9,
        },
      ],
    },
    {
      line: {
        kind: 'check',
        by: 'brom',
        text: 'Brom descarga el hacha: d20 (14) + 5 = 19 contra CA 14.',
        natural: 14,
        verdict: 'Golpea: 13 de daño.',
        tag: '14 + 5 = 19 · Impacta',
      },
      fight: [
        attack({
          rollId: 'a3',
          by: brom,
          target: swordsman,
          range: 'melee',
          natural: 14,
          total: 19,
          outcome: 'hit',
          damage: { spec: '1d12+3', total: 13, damageTypeId: 'slashing' },
        }),
        down(swordsman, brom),
      ],
      falls: 'skeleton-swordsman',
    },
    {
      line: {
        kind: 'master',
        text: 'Vuelve el silencio. La vela no se ha movido ni un poco. ¿Qué hacéis?',
      },
    },
  ],
};

const cellar: Scene = {
  id: 'cellar',
  name: 'Conversación',
  map: stageOf({
    width: 9,
    height: 6,
    rooms: [
      { x: 0, y: 0, width: 5, height: 6, material: 'wood' },
      { x: 5, y: 1, width: 4, height: 4, material: 'cobble' },
    ],
    ambience: [{ kind: 'dust', intensity: 3, x: 5, y: 1, width: 4, height: 4 }],
    doors: [
      [
        { x: 4, y: 2 },
        { x: 5, y: 2 },
      ],
    ],
    props: [
      { propId: 'table', x: 1, y: 0, rotation: 0 },
      { propId: 'bench', x: 1, y: 1, rotation: 0 },
      { propId: 'table', x: 2, y: 5, rotation: 0 },
      { propId: 'barrel', x: 5, y: 1, rotation: 0 },
      { propId: 'barrel', x: 6, y: 1, rotation: 0 },
      { propId: 'barrel', x: 5, y: 4, rotation: 0 },
      { propId: 'crate', x: 8, y: 4, rotation: 0 },
      { propId: 'chest', x: 8, y: 2, rotation: 0 },
    ],
    lights: [
      { x: 0, y: 0, brightFeet: 20, dimFeet: 10, color: '#ffb347', flicker: 'torch' },
      { x: 8, y: 1, brightFeet: 10, dimFeet: 10, color: '#ffe08a', flicker: 'torch' },
    ],
    tokens: [
      hero({ id: 'lira', label: 'Lira', x: 0, y: 3 }, 'tiefling-f-magico'),
      hero({ id: 'toren', label: 'Toren', x: 0, y: 4 }, 'mediano-m-explorador'),
      creature({ id: 'guard', label: 'Guardia', x: 4, y: 2 }, 'guard', {
        kind: 'npc',
        side: 'neutral',
        hidden: false,
      }),
    ],
  }),
  beats: [
    {
      line: {
        kind: 'master',
        text: 'Un guardia cruza la lanza delante de la puerta de la bodega.',
      },
    },
    { line: { kind: 'voice', by: 'guard', text: 'Por aquí no pasa nadie.' } },
    {
      walk: {
        who: 'lira',
        path: [
          { x: 1, y: 3 },
          { x: 2, y: 3 },
          { x: 3, y: 3 },
          { x: 3, y: 2 },
        ],
      },
      line: { kind: 'voice', by: 'lira', text: 'Venimos a contar los barriles. Dos minutos.' },
    },
    {
      line: {
        kind: 'check',
        by: 'lira',
        text: 'Persuasión: d20 (15) + 5 = 20 contra CD 15.',
        natural: 15,
        verdict: 'Éxito.',
        tag: '15 + 5 = 20 · Éxito',
      },
    },
    {
      walk: { who: 'guard', path: [{ x: 4, y: 1 }] },
      line: { kind: 'voice', by: 'guard', text: 'Dos minutos. Ni uno más.' },
    },
    {
      open: [
        { x: 4, y: 2 },
        { x: 5, y: 2 },
      ],
      line: { kind: 'master', text: 'La puerta se abre a una bodega con más polvo que vino.' },
    },
    {
      walk: {
        who: 'toren',
        path: [
          { x: 1, y: 4 },
          { x: 2, y: 3 },
          { x: 3, y: 3 },
          { x: 4, y: 2 },
          { x: 5, y: 2 },
          { x: 6, y: 2 },
          { x: 7, y: 2 },
        ],
      },
      line: { kind: 'voice', by: 'toren', text: 'Un cofre. Miro si tiene trampa.' },
    },
    {
      line: {
        kind: 'check',
        by: 'toren',
        text: 'Investigación: d20 (4) + 2 = 6 contra CD 12.',
        natural: 4,
        verdict: 'Fallo.',
        tag: '4 + 2 = 6 · Fallo',
      },
    },
    {
      line: {
        kind: 'master',
        text: 'No ves nada raro. Eso, claro, no te tranquiliza. ¿Lo abres?',
      },
    },
    { line: { kind: 'voice', by: 'toren', text: 'Lo abro. Muy despacio.' } },
    {
      line: {
        kind: 'check',
        by: 'toren',
        text: 'El cofre tenía trampa. Salvación de Destreza: d20 (1) + 5 = 6 contra CD 12.',
        natural: 1,
        verdict: '¡Pifia! Una llamarada le hace 4 de daño.',
        tag: '1 + 5 = 6 · Fallo',
      },
      fight: [
        {
          kind: 'combat_area',
          who: null,
          damageTypeId: 'fire',
          shape: 'cube',
          cells: [1, 2, 3].flatMap((y) => [7, 8].map((x) => cellCode({ x, y }))),
        },
        {
          kind: 'combat_effect',
          what: 'damage',
          who: { tokenId: 'toren', name: 'Toren' },
          by: null,
          amount: 4,
          damageTypeId: 'fire',
        },
      ],
    },
    { line: { kind: 'voice', by: 'guard', text: '¿Qué ha sido eso?' } },
    { line: { kind: 'voice', by: 'lira', text: 'Nada. Un barril menos que contar.' } },
    {
      line: {
        kind: 'master',
        text: 'Entre el humo, en el fondo del cofre, asoma una llave negra. Y alguien baja por la escalera. ¿Qué hacéis?',
      },
    },
  ],
};

const gallery: Scene = {
  id: 'gallery',
  name: 'Exploración',
  map: stageOf({
    width: 9,
    height: 6,
    rooms: [
      { x: 0, y: 1, width: 6, height: 4, material: 'cave' },
      { x: 6, y: 0, width: 3, height: 6, material: 'cobble' },
    ],
    ambience: [],
    doors: [],
    props: [
      { propId: 'rubble', x: 0, y: 1, rotation: 0 },
      { propId: 'rubble', x: 1, y: 4, rotation: 0 },
      { propId: 'table', x: 7, y: 5, rotation: 0 },
      { propId: 'barrel', x: 8, y: 0, rotation: 0 },
    ],
    lights: [
      { x: 2, y: 1, brightFeet: 15, dimFeet: 15, color: '#ffb347', flicker: 'torch' },
      { x: 8, y: 3, brightFeet: 10, dimFeet: 10, color: '#ffe08a', flicker: 'torch' },
    ],
    tokens: [
      hero({ id: 'vera', label: 'Vera', x: 1, y: 2 }, 'gnomo-f-explorador'),
      hero({ id: 'odo', label: 'Odo', x: 0, y: 2 }, 'goliat-m-combatiente'),
      hero({ id: 'iria', label: 'Iria', x: 0, y: 3 }, 'elfo-f-magico'),
      {
        ...BASE,
        id: 'elder',
        label: 'Anciano',
        x: 7,
        y: 2,
        kind: 'npc',
        side: 'neutral',
        defaultPortrait: 'gente-anciano',
      },
    ],
  }),
  beats: [
    { line: { kind: 'master', text: 'La galería sigue hacia el este. Solo se oye gotear agua.' } },
    {
      walk: { who: 'vera', path: [{ x: 2, y: 2 }] },
      found: {
        id: 'slab',
        kind: 'trap',
        cells: [{ x: 3, y: 2 }],
        anchor: { x: 3, y: 2 },
        sense: null,
      },
      line: {
        kind: 'voice',
        by: 'vera',
        text: 'Alto. Esa losa está suelta.',
        tag: 'Percepción pasiva 16 · Sin tirar',
      },
    },
    {
      line: {
        kind: 'voice',
        by: 'odo',
        text: '¿Qué losa?',
        tag: 'Percepción pasiva 9 · No lo nota',
      },
    },
    {
      line: {
        kind: 'master',
        text: 'Debajo hay un foso. Y, en el fondo, alguien que no preguntó.',
      },
    },
    {
      walk: {
        who: 'iria',
        path: [
          { x: 1, y: 3 },
          { x: 2, y: 3 },
          { x: 3, y: 3 },
          { x: 4, y: 2 },
          { x: 5, y: 2 },
        ],
      },
      found: {
        id: 'wall',
        kind: 'secret',
        cells: [{ x: 5, y: 3 }],
        anchor: { x: 5, y: 3 },
        sense: 'sound',
      },
      line: {
        kind: 'voice',
        by: 'iria',
        text: 'Suena a hueco. Y a alguien.',
        tag: 'Percepción pasiva 15 · Lo oye sin tirar',
      },
    },
    {
      walk: {
        who: 'odo',
        path: [
          { x: 1, y: 3 },
          { x: 2, y: 3 },
          { x: 3, y: 3 },
          { x: 4, y: 4 },
          { x: 5, y: 4 },
        ],
      },
      line: {
        kind: 'check',
        by: 'odo',
        text: 'Odo empuja. Atletismo: d20 (13) + 6 = 19 contra CD 15.',
        natural: 13,
        verdict: 'Éxito.',
        tag: '13 + 6 = 19 · Éxito',
      },
    },
    {
      open: [
        { x: 5, y: 3 },
        { x: 6, y: 3 },
      ],
      line: {
        kind: 'master',
        text: 'La piedra gira. Detrás hay una sala que no sale en ningún mapa.',
      },
    },
    {
      walk: {
        who: 'odo',
        path: [
          { x: 5, y: 3 },
          { x: 6, y: 3 },
        ],
      },
      line: { kind: 'voice', by: 'elder', text: '¿Es que ya nadie llama a la puerta?' },
    },
    { line: { kind: 'voice', by: 'odo', text: 'He llamado. Con el hombro.' } },
    {
      line: {
        kind: 'master',
        text: 'Un anciano os mira con una taza de té en la mano. ¿Qué hacéis?',
      },
    },
  ],
};

export const SHOWCASE: readonly Scene[] = [crypt, cellar, gallery];
