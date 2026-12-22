import type { HomebrewItem } from '../../../src/domain/character/Homebrew';

/** A scimitar made against dragons, wielded and always ready. */
export const homebrew = (over: Partial<HomebrewItem> = {}): HomebrewItem => ({
  id: 'b1000000-0000-4000-8000-000000000001',
  name: 'Cimitarra de escamas',
  baseItemId: 'scimitar',
  equipped: true,
  effects: [
    { kind: 'attack', bonus: 1 },
    {
      kind: 'damage',
      dice: '1d6',
      damageTypeId: null,
      against: { kind: 'type', creatureTypeId: 'dragon' },
    },
  ],
  cost: '',
  uses: { kind: 'always' },
  origin: { kind: 'earlier' },
  madeBy: 'Ane',
  madeOn: '2026-12-22',
  purpose: 'Para vengar al pueblo que quemó el dragón.',
  offRules: false,
  ...over,
});
