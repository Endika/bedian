import { aria, fight, goblin } from './fight';
import { ARIA, BRAN, GM, GOB1 } from './world';

export const llamarada = {
  id: 'Llamarada',
  name: 'Llamarada',
  abilityId: 'dex' as const,
  dc: 13,
  damage: [{ dice: '4d6', damageTypeId: 'fire' }],
  halfOnSuccess: true,
};

/** The fight with the turn of a goblin that has Llamarada, and `cast`, the game master asking `targetIds` to save against it. */
export async function caster() {
  const w = await fight();
  w.fighters.fighters.set(GOB1, { ...goblin, saves: [llamarada] });
  w.fighters.fighters.set(ARIA, { ...aria, saveBonuses: { dex: 2 } });
  w.fighters.fighters.set(BRAN, { initiativeModifier: 0, attacksPerAction: 1, saveBonuses: {} });
  w.passTo(GOB1);
  const cast = (
    targetIds: string[],
    source: object = { entry: 'Llamarada' },
    extra: object = {},
    user = GM,
    tokenId = GOB1,
  ) => w.act(user, { kind: 'save', targetIds, source, ...extra }, { tokenId });
  return { ...w, cast };
}
