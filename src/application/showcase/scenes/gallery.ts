import type { Scene } from '../script';
import { stageOf } from '../stage';
import { BASE, hero } from './cast';

export const gallery: Scene = {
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
