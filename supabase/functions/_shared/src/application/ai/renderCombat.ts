// Generated from src/application/ai/renderCombat.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { DistanceUnit } from '../../domain/campaign/distanceUnit.ts';
import type {
  BriefAttack,
  BriefCreature,
  BriefSave,
  BriefSlot,
  CombatBrief,
  TurnResources,
} from '../../domain/combat/CombatBrief.ts';
import { feetToMeters } from '../../domain/shared/units.ts';

/** What stands for a slot that the reader does not see. */
const UNSEEN_SLOT = 'Desconocido';

const quote = (text: string): string => JSON.stringify(text);

const length = (feet: number, unit: DistanceUnit): string =>
  unit === 'm' ? `${feetToMeters(feet)} m` : `${feet} ft`;

const signed = (value: number): string => (value >= 0 ? `+${value}` : `${value}`);

function slotText(slot: BriefSlot): string {
  const name = slot.name === null ? UNSEEN_SLOT : quote(slot.name);
  const side = slot.side === null ? '' : ` (${slot.side})`;
  return `${slot.current ? '> ' : ''}${slot.position} ${name}${slot.count > 1 ? ` x${slot.count}` : ''}${side}`;
}

const damageText = (damage: BriefAttack['damage']): string =>
  damage
    .map(({ dice, damageTypeId, against }) =>
      against === undefined
        ? `${dice} ${damageTypeId}`
        : `${dice} ${damageTypeId} only against ${against}`,
    )
    .join(' + ');

function attackText(attack: BriefAttack, unit: DistanceUnit): string {
  const named =
    attack.source === 'entry'
      ? `entry ${quote(attack.name)}`
      : `weaponId ${attack.id} ${quote(attack.name)}`;
  return [
    `${named} ${signed(attack.bonus)}`,
    attack.reachFeet === null ? null : `reach ${length(attack.reachFeet, unit)}`,
    attack.normalFeet === null || attack.longFeet === null
      ? null
      : `range ${length(attack.normalFeet, unit)}/${length(attack.longFeet, unit)}`,
    damageText(attack.damage),
  ]
    .filter((part) => part !== null)
    .join(', ');
}

function saveText(save: BriefSave): string {
  const harm =
    save.damage.length === 0
      ? ''
      : `, ${damageText(save.damage)}${save.halfOnSuccess ? ', half on a success' : ''}`;
  return `entry ${quote(save.name)} DC ${save.dc} ${save.abilityId}${harm}`;
}

function leftText(
  { movementFeet, movementLeftFeet, ...free }: TurnResources,
  unit: DistanceUnit,
): string {
  const left = [
    `move ${length(movementLeftFeet, unit)} of ${length(movementFeet, unit)}`,
    free.action ? 'action' : null,
    free.bonus ? 'bonus action' : null,
    free.reaction ? 'reaction' : null,
    free.attacksLeft > 0 ? `${free.attacksLeft} attack${free.attacksLeft > 1 ? 's' : ''}` : null,
  ].filter((part) => part !== null);
  const features = (free.features ?? []).flatMap(({ id, uses }) => {
    if (uses === null) return [id];
    return uses.left > 0 ? [`${id} x${uses.left}`] : [];
  });
  return `left ${left.join(', ')}${features.length === 0 ? '' : `; class ${features.join(', ')}`}`;
}

function creatureText(creature: BriefCreature, unit: DistanceUnit): string {
  const facts = [
    creature.hitPoints === null
      ? null
      : `HP ${creature.hitPoints.current}/${creature.hitPoints.max}`,
    creature.armorClass === null ? null : `AC ${creature.armorClass}`,
    creature.conditions.length === 0 ? null : `conditions ${creature.conditions.join(', ')}`,
    creature.resources === null ? null : leftText(creature.resources, unit),
    creature.divineSpark === undefined ? null : `Divine Spark rolls ${creature.divineSpark}`,
    creature.sees.length === 0
      ? 'sees no foe'
      : `sees ${creature.sees.map(({ tokenId, name, feet }) => `${tokenId} ${quote(name)} ${length(feet, unit)}`).join(', ')}`,
  ].filter((fact) => fact !== null);
  return `- ${creature.tokenId} ${quote(creature.name)}: ${facts.join('; ')}`;
}

/** What the creatures that share it can do, written once: `label (id, id): text`, or `label (all): text` when it is all of them. */
function shared(
  label: string,
  creatures: readonly BriefCreature[],
  textOf: (creature: BriefCreature) => string,
): string[] {
  const groups = new Map<string, string[]>();
  for (const creature of creatures) {
    const text = textOf(creature);
    groups.set(text, [...(groups.get(text) ?? []), creature.tokenId]);
  }
  return [...groups]
    .filter(([text]) => text !== '')
    .map(([text, ids]) => {
      const who = ids.length > 1 && ids.length === creatures.length ? 'all' : ids.join(', ');
      return `${label} (${who}): ${text}`;
    });
}

/**
 * The combat as one reader is told it: the round, the order, and the creatures of the slot in turn that the reader
 * may know of. It writes only what the brief holds, so what the reader may not know is not here to leak.
 */
export function renderCombat(brief: CombatBrief, unit: DistanceUnit): string {
  const { creatures } = brief;
  return [
    '# Combat',
    `Round ${brief.round}. Order, the turn now marked with >: ${brief.slots.map(slotText).join('; ')}`,
    ...(creatures.length === 0
      ? []
      : [
          'In turn:',
          ...creatures.map((creature) => creatureText(creature, unit)),
          ...shared('Attacks', creatures, (c) =>
            c.attacks.map((a) => attackText(a, unit)).join(' | '),
          ),
          ...shared('Saves they ask for', creatures, (c) => c.saves.map(saveText).join(' | ')),
        ]),
    'Hit points are as of now: every blow the recent turns tell is off them already. Never apply it again, nor ask a player how many are left. Whoever has any left is on their feet and acts in their turn, even if they were told fallen.',
  ].join('\n');
}
