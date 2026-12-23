import type { Scene } from '../script';
import { stageOf } from '../stage';
import { archer, attack, brom, creature, down, FOE, hero, naira, swordsman } from './cast';

export const crypt: Scene = {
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
