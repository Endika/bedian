import { parseDiceSpec } from '../../domain/dice/parseDiceSpec';
import type { AbilityId, Monster, MonsterDamage } from '../../domain/rules/RuleProfile';
import { formatSigned } from '../compendium/format';
import { FALLS } from './attackResult';
import type { Act, CustomAttack, CustomSave, Economy, SaveOutcome } from './CombatGateway';
import {
  BAD_BONUS,
  BAD_DAMAGE,
  BAD_DC,
  ECONOMY_LABELS,
  NO_ABILITY,
  NO_DAMAGE_TYPE,
  SAVE_WORD,
} from './combatTexts';

type Named = { id: string; name: string };

const MAX_BONUS = 100;
const MAX_DC = 100;
const MAX_DAMAGE = 40;
/** What the server takes at most for one saving throw. */
export const MAX_SAVE_TARGETS = 20;

/** An attack or a saving throw of the stat block of a creature, as it reads in a list. */
export type EntryChoice = {
  id: string;
  name: string;
  label: string;
  economy: Economy;
};

const SECTIONS = [
  ['actions', 'action'],
  ['bonusActions', 'bonus'],
  ['reactions', 'reaction'],
] as const;

const lower = (text: string): string => text.toLowerCase();

const damageText = (damage: readonly MonsterDamage[], types: readonly Named[]): string =>
  damage
    .map(({ dice, damageTypeId }) => {
      const type = types.find(({ id }) => id === damageTypeId)?.name ?? damageTypeId;
      return `${dice} ${lower(type)}`;
    })
    .join(' + ');

const spent = (economy: Economy): string =>
  economy === 'action' ? '' : ` (${lower(ECONOMY_LABELS[economy])})`;

/** «Cimitarra +4, 1d6+2 cortante»: what the stat block makes an attack roll of, in the order it prints it. */
export function entryAttacks(monster: Monster, types: readonly Named[]): EntryChoice[] {
  return SECTIONS.flatMap(([section, economy]) =>
    monster[section].flatMap(({ name, attack }) =>
      attack === null
        ? []
        : [
            {
              id: `${economy}:${name}`,
              name,
              economy,
              label: `${name} ${formatSigned(attack.bonus)}${
                attack.damage.length === 0 ? '' : `, ${damageText(attack.damage, types)}`
              }${spent(economy)}`,
            },
          ],
    ),
  );
}

/** «Aliento: salvación de Destreza CD 13, 2d6 fuego, mitad si la supera»: what the stat block asks a saving throw of. */
export function entrySaves(
  monster: Monster,
  abilities: readonly Named[],
  types: readonly Named[],
): EntryChoice[] {
  return SECTIONS.flatMap(([section, economy]) =>
    monster[section].flatMap(({ name, save }) =>
      save === null
        ? []
        : [
            {
              id: `${economy}:${name}`,
              name,
              economy,
              label: `${name}: ${SAVE_WORD} de ${abilities.find(({ id }) => id === save.abilityId)?.name ?? save.abilityId} CD ${save.dc}${
                save.damage.length === 0 ? '' : `, ${damageText(save.damage, types)}`
              }${save.halfOnSuccess ? ', mitad si la supera' : ''}${spent(economy)}`,
            },
          ],
    ),
  );
}

export type Checked<T> = { ok: true; value: T } | { ok: false; message: string };

const whole = (text: string): number | null =>
  /^[+-]?\d+$/.test(text.trim()) ? Number(text.trim()) : null;

/** Plain dice such as `2d6+3`, or a number: nothing to compare, keep or hit on. */
function isDamage(text: string): boolean {
  if (text.length < 1 || text.length > MAX_DAMAGE) return false;
  if (/^\d+$/.test(text)) return true;
  try {
    const { terms, comparison } = parseDiceSpec(text);
    return (
      comparison === null &&
      terms.every((term) => term.kind === 'constant' || (term.keep === null && term.hit === null))
    );
  } catch {
    return false;
  }
}

/** What the form of an attack made up on the spot holds, as typed. */
export type AttackForm = {
  bonus: string;
  damage: string;
  damageTypeId: string;
  range: 'melee' | 'ranged';
};

export const BLANK_ATTACK: AttackForm = { bonus: '', damage: '', damageTypeId: '', range: 'melee' };

/** The attack that the form makes, or what is wrong with it, in Spanish. */
export function customAttack(form: AttackForm): Checked<CustomAttack> {
  const bonus = whole(form.bonus);
  if (bonus === null || Math.abs(bonus) > MAX_BONUS) return { ok: false, message: BAD_BONUS };
  const damage = form.damage.trim();
  if (!isDamage(damage)) return { ok: false, message: BAD_DAMAGE };
  if (form.damageTypeId === '') return { ok: false, message: NO_DAMAGE_TYPE };
  return {
    ok: true,
    value: { bonus, damage, damageTypeId: form.damageTypeId, range: form.range },
  };
}

/** What the form of a saving throw made up on the spot holds, as typed. */
export type SaveForm = {
  abilityId: AbilityId | '';
  dc: string;
  damage: string;
  damageTypeId: string;
  halfOnSuccess: boolean;
  conditionId: string;
};

export const BLANK_SAVE: SaveForm = {
  abilityId: '',
  dc: '',
  damage: '',
  damageTypeId: '',
  halfOnSuccess: false,
  conditionId: '',
};

/** The saving throw that the form makes, or what is wrong with it, in Spanish. Without damage there is no half and no type. */
export function customSave(form: SaveForm): Checked<CustomSave> {
  if (form.abilityId === '') return { ok: false, message: NO_ABILITY };
  const dc = whole(form.dc);
  if (dc === null || dc < 0 || dc > MAX_DC) return { ok: false, message: BAD_DC };
  const damage = form.damage.trim();
  if (damage !== '' && !isDamage(damage)) return { ok: false, message: BAD_DAMAGE };
  if (damage !== '' && form.damageTypeId === '') return { ok: false, message: NO_DAMAGE_TYPE };
  return {
    ok: true,
    value: {
      abilityId: form.abilityId,
      dc,
      damage: damage === '' ? null : damage,
      damageTypeId: damage === '' ? null : form.damageTypeId,
      halfOnSuccess: damage !== '' && form.halfOnSuccess,
      conditionId: form.conditionId === '' ? null : form.conditionId,
    },
  };
}

/** The attack that `source` makes against `targetId`, spending what the entry says or the action. */
export const attackAct = (
  targetId: string,
  source: Extract<Act, { kind: 'attack' }>['source'],
  economy: Economy,
): Act => ({ kind: 'attack', targetId, source, economy });

/** The saving throw of `source` asked of `targetIds`. */
export const saveAct = (
  targetIds: readonly string[],
  source: Extract<Act, { kind: 'save' }>['source'],
  economy: Economy,
): Act => ({ kind: 'save', targetIds, source, economy });

/** What the game master is told at once of a saving throw, for the live region: each creature, how it went and what became of it. */
export function saveResultText(
  saves: readonly SaveOutcome[],
  names: { save: string; targets: Readonly<Record<string, string>> },
): string {
  if (saves.length === 0) return `${names.save}: hecho. El resultado está en el chat.`;
  const each = saves.map((one) => {
    const who = names.targets[one.tokenId] ?? one.tokenId;
    const total = one.total === null ? '' : `${one.total}, `;
    const lost = one.damage === null ? '' : `, ${one.damage} de daño`;
    const fell = one.fell === null ? '' : `, ${FALLS[one.fell]}`;
    return `${who}: ${total}${one.outcome === 'success' ? 'la supera' : 'falla'}${lost}${fell}.`;
  });
  return `${names.save}. ${each.join(' ')}`;
}
