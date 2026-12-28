import { areaCells, cellOfCode } from '../../../domain/board/areaCells';
import type { Scene } from '../script';
import { stageOf } from '../stage';
import { creature, hero } from './cast';

const CELLAR = { width: 9, height: 6, cellFeet: 5 };

export const cellar: Scene = {
  id: 'cellar',
  name: 'Conversación',
  map: stageOf({
    ...CELLAR,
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
          shape: 'sphere',
          cells: areaCells({ shape: 'sphere', x: 8, y: 2, feet: 10 }, CELLAR).filter(
            (code) => cellOfCode(code).y > 0,
          ),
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
