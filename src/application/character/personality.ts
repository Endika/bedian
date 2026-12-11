import type { Personality } from '../../domain/character/Character';

export const PERSONALITY_FIELDS: readonly {
  field: keyof Personality;
  label: string;
  hint: string;
}[] = [
  {
    field: 'traits',
    label: 'Rasgos de personalidad',
    hint: 'Cómo habla, cómo actúa, qué detalle la hace inconfundible.',
  },
  { field: 'ideals', label: 'Ideales', hint: 'Lo que cree y por lo que lucharía.' },
  { field: 'bonds', label: 'Vínculos', hint: 'Personas, lugares o promesas que le importan.' },
  { field: 'flaws', label: 'Defectos', hint: 'Lo que le mete en líos.' },
  {
    field: 'relationships',
    label: 'Relaciones y personalidad',
    hint: 'Lo que quieras contar: familia, amistades, a quién admira o teme.',
  },
];

export const PERSONALITY_PRIVACY =
  'Todo esto es opcional y privado: se guarda con tu personaje, solo lo ves tú y se usa únicamente para que el máster IA dé color a tus partidas. Escribe ficción, nunca datos de personas reales.';
